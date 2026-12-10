import { Injectable } from "@nestjs/common";
import { sql } from "kysely";
import type { WaitlistType } from "../../scheduling/domain/availability.service";
import { laboratoryTimeZone } from "../../scheduling/persistence/availability.repository";
import { STUDENT_ROLE_NAME } from "../../identity/domain/services/user-identity.service";
import type { ReservationInput, ReservationTransaction } from "../../reservations/persistence/reservation.repository";
import { slotStartsAt, waitlistFrom, waitlistStatus, waitingForSlot } from "./waitlist-queries";

export const waitlistStatuses = ["waiting", "withdrawn", "expired", "converted", "rejected"] as const;
type WaitlistStatus = typeof waitlistStatuses[number];

export interface WaitlistInput extends Omit<ReservationInput, "courseGroup"> {
  type: WaitlistType;
  acceptsOtherSlot: boolean;
}

export interface WaitlistEntry {
  id: string;
  laboratoryId: string;
  laboratoryName: string;
  activityId: string;
  activityName: string;
  timeSlotId: string;
  attendees: number | null;
  startsAt: Date;
  endsAt: Date;
  requestedAt: Date;
  type: WaitlistType;
  requestedType: WaitlistType;
  acceptsOtherSlot: boolean;
  status: WaitlistStatus;
  position: number | null;
  assignment: { reservationId: string; timeSlotId: string; startsAt: string; endsAt: string; status: string } | null;
  outcomeReason: string | null;
}

export const waitlistViews = ["active", "resolved"] as const;
export interface LaboratoryWaitlistFilter {
  view: typeof waitlistViews[number];
  date?: string;
  activityId?: string;
  type?: WaitlistType;
}

export interface LaboratoryWaitlistRequest {
  id: string;
  applicantName: string;
  attendees: number | null;
  requestedAt: Date;
  acceptsOtherSlot: boolean;
  status: WaitlistStatus;
}

interface LaboratoryWaitlistRow extends LaboratoryWaitlistRequest {
  activityId: string;
  activityName: string;
  timeSlotId: string;
  startsAt: Date;
  endsAt: Date;
  type: WaitlistType;
  minimumAttendees: number;
}

export interface AllocationCandidate {
  id: string;
  userId: string;
  activityId: string;
  timeSlotId: string;
  requestedDay: string;
  requestedStartsAt: Date;
  attendees: number | null;
  type: WaitlistType;
  acceptsOtherSlot: boolean;
  legacyReservationId: string | null;
  eligible: boolean;
}

interface AllocationSlot {
  id: string;
  startsAt: Date;
  endsAt: Date;
}

interface Laboratory {
  id: string;
  name: string;
  schema_name: string;
}

@Injectable()
export class WaitlistRepository {
  async laboratories(transaction: ReservationTransaction) {
    return (await sql<Laboratory>`select id::text, name, schema_name from public.laboratories order by id`.execute(transaction)).rows;
  }

  async find(transaction: ReservationTransaction, lab: Laboratory, userId: string, now: Date,
    filter?: { id: string } | { operationId: string }) {
    const schema = lab.schema_name;
    const locator = !filter ? sql`true` : "id" in filter ? sql`entry.id = ${filter.id}` : sql`entry.operation_id = ${filter.operationId}`;
    return (await sql<WaitlistEntry>`
      with entries as (
        select entry.id, entry.student_id, slot.id as slot_id, entry.type, coalesce(entry.original_type, entry.type) as requested_type,
          entry.created_at, entry.operation_id, entry.outcome_reason,
          (${waitingForSlot} and ${slotStartsAt()} > ${now}) as active,
          ${waitlistStatus(now)} as status,
          entry.accepts_other_slot, coalesce(entry.attendees, linked.registered_attendees) as attendees,
          ${slotStartsAt()} as starts_at, (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as ends_at,
          rule.activity_id, activity.name as activity_name,
          case when linked.id is not null and linked.status <> 'pending_spot_availability' then
            json_build_object('reservationId', linked.id::text, 'timeSlotId', coalesce(assigned.id, slot.id)::text,
              'startsAt', (coalesce(assigned.date, slot.date) + coalesce(assigned.start_time, slot.start_time)) at time zone ${laboratoryTimeZone},
              'endsAt', (coalesce(assigned.date, slot.date) + coalesce(assigned.end_time, slot.end_time)) at time zone ${laboratoryTimeZone},
              'status', case when linked.status in ('pending_approval', 'pending_training_approval')
                and (current_slot.date + current_slot.start_time) at time zone ${laboratoryTimeZone} <= ${now} then 'expired'
                when linked.status in ('pending_approval', 'pending_training_approval') and linked.approval_expires_at <= ${now} then 'expired'
                else linked.status end) end as assignment
        from ${waitlistFrom(schema)}
        left join ${sql.table(`${schema}.time_slots`)} assigned on assigned.id = entry.assigned_time_slot_id
        left join ${sql.table(`${schema}.time_slots`)} current_slot on current_slot.id = linked.time_slot_id
        join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
        join ${sql.table(`${schema}.activities`)} activity on activity.id = rule.activity_id
      )
      select entry.id::text, ${lab.id}::text as "laboratoryId", ${lab.name}::text as "laboratoryName",
        entry.activity_id::text as "activityId", entry.activity_name as "activityName", entry.slot_id::text as "timeSlotId",
        entry.attendees, entry.starts_at as "startsAt", entry.ends_at as "endsAt", entry.created_at as "requestedAt",
        entry.type, entry.requested_type as "requestedType", entry.accepts_other_slot as "acceptsOtherSlot",
        entry.status, entry.assignment, entry.outcome_reason as "outcomeReason",
        case when entry.active then 1 + (
          select count(*)::integer from entries earlier
          where earlier.active and earlier.slot_id = entry.slot_id and earlier.type = entry.type
            and (earlier.created_at, earlier.id) < (entry.created_at, entry.id)
        ) end as position
      from entries entry
      where entry.student_id = ${userId} and ${locator}
      order by entry.starts_at, entry.id
    `.execute(transaction)).rows;
  }

  async listLaboratory(transaction: ReservationTransaction, schema: string, filter: LaboratoryWaitlistFilter, now: Date) {
    const entries = await sql<LaboratoryWaitlistRow>`
      with scoped_entries as (
        select entry.id as request_id, applicant.full_name as "applicantName",
          coalesce(entry.attendees, linked.registered_attendees) as attendees,
          entry.created_at as "requestedAt", entry.accepts_other_slot as "acceptsOtherSlot",
          ${waitlistStatus(now)} as status,
          activity.id::text as "activityId", activity.name as "activityName", slot.id as slot_id,
          ${slotStartsAt()} as "startsAt", (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as "endsAt",
          entry.type, current_rule.min_participants as "minimumAttendees"
        from ${waitlistFrom(schema)}
        join public.users applicant on applicant.id = entry.student_id
        join ${sql.table(`${schema}.activity_rules`)} slot_rule on slot_rule.id = slot.activity_rule_id
        join ${sql.table(`${schema}.activities`)} activity on activity.id = slot_rule.activity_id
        join lateral (
          select min_participants from ${sql.table(`${schema}.activity_rules`)}
          where activity_id = activity.id order by version desc limit 1
        ) current_rule on true
        where (${filter.activityId ?? null}::bigint is null or activity.id = ${filter.activityId ?? null})
          and (${filter.type ?? null}::text is null or entry.type = ${filter.type ?? null})
          and (${filter.date ?? null}::date is null or slot.date = ${filter.date ?? null})
      )
      select request_id::text as id, "applicantName", attendees, "requestedAt", "acceptsOtherSlot", status,
        "activityId", "activityName", slot_id::text as "timeSlotId", "startsAt", "endsAt", type, "minimumAttendees"
      from scoped_entries
      where (status = 'waiting') = ${filter.view === "active"}
      order by "startsAt", "activityName", slot_id, type, "requestedAt", request_id
    `.execute(transaction);
    return entries.rows;
  }

  async auditLaboratoryRead(transaction: ReservationTransaction, lab: Laboratory, actor: string, filter: LaboratoryWaitlistFilter, now: Date) {
    await sql`
      insert into ${sql.table(`${lab.schema_name}.audit_logs`)} (user_id, action, entity, entity_id, result, detail, created_at)
      values (${actor}, 'waitlist.laboratory_list_read', 'laboratory', ${lab.id}, 'success', ${JSON.stringify(filter)}::jsonb, ${now})
    `.execute(transaction);
  }

  async candidates(transaction: ReservationTransaction, schema: string, now: Date) {
    return (await sql<AllocationCandidate>`
      select entry.id::text, entry.student_id::text as "userId", rule.activity_id::text as "activityId",
        slot.id::text as "timeSlotId", to_char(slot.date, 'YYYY-MM-DD') as "requestedDay",
        ${slotStartsAt()} as "requestedStartsAt",
        coalesce(entry.attendees, linked.registered_attendees) as attendees,
        entry.type, entry.accepts_other_slot as "acceptsOtherSlot", linked.id::text as "legacyReservationId",
        (owner.is_active and role.name = ${STUDENT_ROLE_NAME} and exists (
          select 1 from public.policy_acceptances accepted
          join public.data_policies policy on policy.id = accepted.data_policy_id and policy.is_current
          where accepted.user_id = owner.id
        )) as eligible
      from ${waitlistFrom(schema)}
      join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
      join public.users owner on owner.id = entry.student_id
      join public.roles role on role.id = owner.role_id
      where ${waitingForSlot} and ${slotStartsAt()} > ${now}
      order by entry.created_at, entry.id
    `.execute(transaction)).rows;
  }

  async targets(transaction: ReservationTransaction, schema: string, candidate: AllocationCandidate, now: Date) {
    return (await sql<AllocationSlot>`
      select slot.id::text, ${slotStartsAt()} as "startsAt",
        (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as "endsAt"
      from ${sql.table(`${schema}.time_slots`)} slot
      join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
      join lateral (
        select max_booking_notice_minutes from ${sql.table(`${schema}.activity_rules`)}
        where activity_id = rule.activity_id order by version desc limit 1
      ) current_rule on true
      where rule.activity_id = ${candidate.activityId} and (slot.id = ${candidate.timeSlotId} or (
        ${candidate.acceptsOtherSlot} and slot.is_active and ${slotStartsAt()} > ${now}
        and ${slotStartsAt()} <= ${now}::timestamptz + current_rule.max_booking_notice_minutes * interval '1 minute'
      ))
      order by (slot.id = ${candidate.timeSlotId}) desc, ${slotStartsAt()}, slot.id
    `.execute(transaction)).rows;
  }

  async pendingReleases(transaction: ReservationTransaction, schema: string) {
    return (await sql<AllocationSlot>`
      select slot.id::text, ${slotStartsAt()} as "startsAt",
        (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as "endsAt"
      from ${sql.table(`${schema}.waitlist_releases`)} release
      join ${sql.table(`${schema}.time_slots`)} slot on slot.id = release.time_slot_id
    `.execute(transaction)).rows;
  }

  async clearReleases(transaction: ReservationTransaction, schema: string) {
    await sql`delete from ${sql.table(`${schema}.waitlist_releases`)}`.execute(transaction);
  }

  async transfer(transaction: ReservationTransaction, schema: string, candidate: AllocationCandidate) {
    await sql`update ${sql.table(`${schema}.waitlist_entries`)}
      set original_type = coalesce(original_type, type), type = 'incomplete_minimum' where id = ${candidate.id}`.execute(transaction);
    await this.auditAllocation(transaction, schema, candidate, "waitlist.transferred", null, null);
  }

  async accept(transaction: ReservationTransaction, schema: string, candidate: AllocationCandidate, reservationId: string,
    slotId: string, groupId: string | null, now: Date) {
    await sql`update ${sql.table(`${schema}.waitlist_entries`)} set status = 'accepted',
      time_slot_id = ${candidate.timeSlotId}, assigned_time_slot_id = ${slotId}, reservation_id = ${reservationId},
      notified_at = case when created_at < ${now} then ${now}::timestamptz end where id = ${candidate.id}`.execute(transaction);
    await this.auditAllocation(transaction, schema, candidate, "waitlist.converted", reservationId, groupId);
  }

  async reject(transaction: ReservationTransaction, schema: string, candidate: AllocationCandidate, reason: string, now: Date) {
    await sql`update ${sql.table(`${schema}.waitlist_entries`)} set status = 'rejected', outcome_reason = ${reason}
      where id = ${candidate.id}`.execute(transaction);
    if (candidate.legacyReservationId) {
      await sql`update ${sql.table(`${schema}.reservations`)} set status = 'rejected', qr_code_hash = null
        where id = ${candidate.legacyReservationId} and status = 'pending_spot_availability'`.execute(transaction);
    }
    await sql`insert into ${sql.table(`${schema}.notifications`)} (user_id, message, created_at)
      values (${candidate.userId}, ${`No pudimos asignar su solicitud en lista de espera. ${reason}`}, ${now})`.execute(transaction);
    await this.auditAllocation(transaction, schema, candidate, "waitlist.rejected", null, null);
  }

  private async auditAllocation(transaction: ReservationTransaction, schema: string, candidate: AllocationCandidate,
    action: string, reservationId: string | null, groupId: string | null) {
    await sql`insert into ${sql.table(`${schema}.audit_logs`)} (action, entity, entity_id, result, detail)
      values (${action}, 'waitlist_entry', ${candidate.id}, 'success',
        jsonb_build_object('actor', 'worker', 'type', ${candidate.type}::text,
          'reservationId', ${reservationId}::text, 'groupId', ${groupId}::text))`
      .execute(transaction);
  }

  async insert(transaction: ReservationTransaction, schema: string, userId: string, input: WaitlistInput, key: string, now: Date) {
    const { rows: [entry] } = await sql<{ id: string }>`
      insert into ${sql.table(`${schema}.waitlist_entries`)}
        (student_id, time_slot_id, attendees, type, accepts_other_slot, operation_id, created_at, updated_at)
      values (${userId}, ${input.timeSlotId}, ${input.attendees}, ${input.type}, ${input.acceptsOtherSlot}, ${key}, ${now}, ${now})
      returning id::text
    `.execute(transaction);
    return entry.id;
  }

  async withdraw(transaction: ReservationTransaction, schema: string, id: string) {
    await sql`update ${sql.table(`${schema}.waitlist_entries`)} set status = 'cancelled' where id = ${id}`.execute(transaction);
  }

  async expire(transaction: ReservationTransaction, schema: string, now: Date) {
    await sql`
      with expired as (
        update ${sql.table(`${schema}.waitlist_entries`)} target set status = 'expired'
        where target.id in (select entry.id from ${waitlistFrom(schema)} where ${waitingForSlot} and ${slotStartsAt()} <= ${now})
        returning target.id
      )
      insert into ${sql.table(`${schema}.audit_logs`)} (action, entity, entity_id, result, created_at)
      select 'waitlist.expired', 'waitlist_entry', id, 'success', ${now} from expired
    `.execute(transaction);
  }

  async audit(transaction: ReservationTransaction, schema: string, actor: string, action: string, id: string | null) {
    await sql`
      insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result, detail)
      values (${actor}, ${action}, 'waitlist_entry', ${id}, 'success', jsonb_build_object('scope', 'own_waitlist_entries'))
    `.execute(transaction);
  }
}
