import { laboratoryAdministrators } from "../../identity/persistence/laboratory-admin-scope";
import { INSTRUCTOR_ROLE_NAME } from "../../identity/domain/services/user-identity.service";
import { Injectable } from "@nestjs/common";
import { type Transaction, sql } from "kysely";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import type { PracticeAttendance, PracticeDecision } from "../../attendance/domain/practice-attendance";
import { attendanceCapacity, groupAttendance, isPracticeReservation, practiceAttendanceProjection, practiceDecisionJoin,
  practiceDecisionProjection } from "../../attendance/persistence/practice-attendance-queries";
import { approvalDeadline, approvalHoldActive, laboratoryTimeZone } from "../../scheduling/persistence/availability.repository";
import { dailyReservationCount } from "./daily-reservation-count";
import { slotStartsAt, waitlistFrom, waitingForSlot } from "../../waitlists/persistence/waitlist-queries";
import { issueReservationCredential } from "./reservation-credentials";
import { queueWaitlistRelease } from "../../waitlists/persistence/waitlist-releases";

export type ReservationTransaction = Transaction<Record<never, never>>;
export type ReviewType = "admin_approval" | "instructor_endorsement";
export const cancellationTypes = ["on_time", "late"] as const;
export type CancellationType = (typeof cancellationTypes)[number];
export const reschedulingCauses = ["requester", "laboratory"] as const;
export type ReschedulingCause = (typeof reschedulingCauses)[number];
export interface ReservationInput {
  activityId: string;
  timeSlotId: string;
  attendees: number;
  courseGroup?: string | null;
  trainingSlotId?: string;
}
export interface ReservationSummary extends ReservationInput {
  laboratoryName: string;
  activityName: string;
  startsAt: Date;
  endsAt: Date;
  cancellationDeadline: Date;
  rescheduleDeadline: Date;
  reviews: ReviewType[];
  requiresFollowUpReview?: boolean;
  trainingPending?: boolean;
}
export interface ReservationReceipt extends Omit<ReservationSummary, "attendees" | "cancellationDeadline" | "rescheduleDeadline"> {
  id: string;
  reference: string | null;
  status: string;
  attendees: number | null;
  cancellationDeadline: Date | null;
  rescheduleDeadline: Date | null;
  requestedAt: Date;
  confirmedAt: Date | null;
  approvalExpiresAt: Date | null;
  outcomeReason?: string | null;
  practiceDecision?: PracticeDecision | null;
}

export interface OwnReservation extends Pick<ReservationReceipt, "id" | "reference" | "status" | "attendees" |
  "laboratoryName" | "activityName" | "startsAt" | "endsAt" | "cancellationDeadline" | "rescheduleDeadline" | "courseGroup"> {
  laboratoryId: string;
  revision: number;
  reviews: ReviewType[];
  outcomeReason: string | null;
  practiceDecision: PracticeDecision | null;
  cancellationType: CancellationType | null;
  cancelledAt: Date | null;
  trainingLinked?: boolean;
  trainingPending?: boolean;
}

export interface OwnReservationWithAttendance extends OwnReservation {
  activityId: string;
  actualAttendees: number | null;
}

export interface AgendaReservation extends OwnReservationWithAttendance {
  training: boolean;
  responsibleId: string;
  responsibleName: string;
  attendance: PracticeAttendance | null;
  hasFollowUpNote: boolean;
  hasFollowUpHistory: boolean;
}

export interface AgendaOccupancy {
  startsAt: Date;
  endsAt: Date;
  people: number;
  capacity: number;
}

export interface AgendaBlock {
  id: string;
  activityId: string | null;
  activityName: string | null;
  startsAt: Date;
  endsAt: Date;
  reason: string;
  status: string;
}

export interface Laboratory {
  code: string;
  schema_name: string;
  max_capacity: number;
  daily_limit: number;
  admin_id: string;
  administratorIds: string[];
  name: string;
  status: string;
}

@Injectable()
export class ReservationRepository {
  constructor(private readonly database: DatabaseService) {}

  transaction<T>(work: (transaction: ReservationTransaction) => Promise<T>, isolation: "read committed" | "repeatable read" = "read committed") {
    return this.database.db.transaction().setIsolationLevel(isolation).execute(work);
  }

  async laboratory(transaction: ReservationTransaction, id: string, lock = false) {
    if (lock) await sql`select id from public.laboratories where id = ${id} for no key update`.execute(transaction);
    const { rows: [laboratory] } = await sql<Laboratory>`
      select schema_name, max_capacity, daily_reservation_limit as daily_limit, admin_id, name, code, status,
        ${laboratoryAdministrators("laboratories")} as "administratorIds"
      from public.laboratories where id = ${id}
    `.execute(transaction);
    return laboratory;
  }

  async lockStudent(transaction: ReservationTransaction, userId: string) {
    await sql`select id from public.users where id = ${userId} for no key update`.execute(transaction);
  }

  async clock(transaction: ReservationTransaction) {
    const { rows: [row] } = await sql<{ time: Date }>`select clock_timestamp() as time`.execute(transaction);
    return row.time;
  }

  listOwn(userId: string, groupsOnly = false) {
    return this.database.db.transaction().setIsolationLevel("repeatable read").execute(async (transaction) => {
      const asOf = await this.clock(transaction);
      const { rows: laboratories } = await sql<{ id: string; name: string; schema_name: string }>`
        select id::text, name, schema_name from public.laboratories order by id
      `.execute(transaction);
      const reservations: OwnReservationWithAttendance[] = [];
      for (const { id, name, schema_name: schema } of laboratories) {
        const { rows } = await sql<OwnReservationWithAttendance>`
          select reservation.id::text as id, ${id}::text as "laboratoryId", ${name}::text as "laboratoryName",
            activity.name as "activityName", reservation.revision, reservation.reference, reservation.registered_attendees as attendees,
            activity.id::text as "activityId", reservation.actual_attendees as "actualAttendees",
            (reservation.type = 'training' or reservation.training_reservation_id is not null) as "trainingLinked",
            (reservation.training_reservation_id is not null and prerequisite.status = 'pending_approval') as "trainingPending",
            ${practiceDecisionProjection} as "practiceDecision",
            reservation.course_group as "courseGroup",
            (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} as "startsAt",
            (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as "endsAt",
            reservation.cancellation_deadline as "cancellationDeadline", reservation.reschedule_deadline as "rescheduleDeadline",
            reservation.cancellation_type as "cancellationType", reservation.cancelled_at as "cancelledAt",
            case when reservation.status in ('pending_approval', 'pending_training_approval')
              and not (${approvalHoldActive(schema, asOf)}) then 'expired'
              else reservation.status end as status,
            array(select distinct request.type from ${sql.table(`${schema}.requests`)} request
              where request.reservation_id = reservation.id and request.reservation_revision = reservation.revision and request.status = 'on_hold'
                and request.type in ('admin_approval', 'instructor_endorsement')
                and (${approvalHoldActive(schema, asOf)})) as reviews,
            case
              when reservation.status = 'cancelled_by_lab' then reservation.cancellation_reason
              when reservation.status = 'expired' or (reservation.status in ('pending_approval', 'pending_training_approval')
                and not (${approvalHoldActive(schema, asOf)})) then 'Venció el plazo de aprobación.'
              when reservation.status = 'rejected' then (select request.recipient_note from ${sql.table(`${schema}.requests`)} request
                where request.reservation_id = reservation.id and request.reservation_revision = reservation.revision and request.status = 'rejected' order by request.id limit 1)
            end as "outcomeReason"
          from ${sql.table(`${schema}.reservations`)} reservation
          join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
          join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
          join ${sql.table(`${schema}.activities`)} activity on activity.id = rule.activity_id
          left join ${sql.table(`${schema}.reservations`)} prerequisite on prerequisite.id = reservation.training_reservation_id
          ${practiceDecisionJoin(schema)}
          where reservation.user_id = ${userId} and (${!groupsOnly} or reservation.type = 'teaching_practice')
            and not (reservation.status = 'pending_spot_availability' and exists (
              select 1 from ${sql.table(`${schema}.waitlist_entries`)} entry
              where entry.reservation_id = reservation.id and entry.student_id = ${userId}
            ))
          order by reservation.id
        `.execute(transaction);
        await sql`
          insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, result, detail, created_at)
          values (${userId}, 'reservation.list_read', 'reservation', 'success',
            jsonb_build_object('scope', ${groupsOnly ? "own_group_reservations" : "own_reservations"}::text), ${asOf})
        `.execute(transaction);
        for (const row of rows) reservations.push(row);
      }
      return { asOf, reservations };
    });
  }

  async listAgenda(transaction: ReservationTransaction, lab: Laboratory, laboratoryId: string, date: string,
    asOf: Date, actor: string, dateTo: string = date) {
    const schema = lab.schema_name;
    const { rows } = await sql<AgendaReservation>`
      select reservation.id::text as id, ${laboratoryId}::text as "laboratoryId", ${lab.name}::text as "laboratoryName",
        activity.id::text as "activityId", activity.name as "activityName", owner.full_name as "responsibleName",
        owner.id::text as "responsibleId", reservation.actual_attendees as "actualAttendees",
        reservation.type = 'training' as training,
        (reservation.type = 'training' or reservation.training_reservation_id is not null) as "trainingLinked",
        reservation.reference, reservation.course_group as "courseGroup", reservation.revision,
        reservation.registered_attendees as attendees,
        ${practiceDecisionProjection} as "practiceDecision",
        case when ${isPracticeReservation} or reservation.type = 'training' then jsonb_build_object(
          'actualAttendees', reservation.actual_attendees, 'attendancePlaces', reservation.attendance_places, 'minimumAttendees', attendance_rule.min_participants,
          'maximumAttendees', ${attendanceCapacity}, 'activityMaximum', attendance_rule.max_participants,
          'entryAt', (
            select event.created_at from ${sql.table(`${schema}.audit_logs`)} event
            where event.action = 'attendance.recorded' and event.detail ->> 'source' = 'qr' and event.entity_id = reservation.id
              and (event.detail ->> 'revision')::int = reservation.revision
            order by event.created_at, event.id limit 1
          ),
          'attendanceRecord', (
            select jsonb_build_object('registeredAt', event.created_at, 'registeredBy', administrator.email,
              'source', case when event.action = 'attendance.corrected' then 'correction'
                when exists (
                  select 1 from ${sql.table(`${schema}.audit_logs`)} entry
                  where entry.entity_id = reservation.id and entry.action = 'attendance.recorded'
                    and entry.detail ->> 'source' = 'qr' and (entry.detail ->> 'revision')::int = reservation.revision
                ) then 'qr' else 'manual' end)
            from ${sql.table(`${schema}.audit_logs`)} event
            left join public.users administrator on administrator.id = event.user_id
            where event.entity_id = reservation.id and event.action in ('attendance.recorded', 'attendance.corrected')
              and (event.detail ->> 'revision')::int = reservation.revision
            order by event.created_at desc, event.id desc limit 1
          )
        ) || case when reservation.waitlist_group_id is not null then jsonb_build_object('groupAttendees', ${groupAttendance(schema)})
          else '{}'::jsonb end end as attendance,
        (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} as "startsAt",
        (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as "endsAt",
        case when reservation.status in ('pending_approval', 'pending_training_approval') and not (${approvalHoldActive(schema, asOf)})
          then 'expired' else reservation.status end as status,
        reservation.cancellation_reason as "outcomeReason", reservation.cancellation_deadline as "cancellationDeadline",
        reservation.cancellation_type as "cancellationType", reservation.cancelled_at as "cancelledAt",
        reservation.reschedule_deadline as "rescheduleDeadline",
        exists (select 1 from ${sql.table(`${schema}.follow_up_notes`)} note
          where note.user_id = reservation.user_id and note.remaining_requests > 0) as "hasFollowUpNote",
        exists (select 1 from ${sql.table(`${schema}.follow_up_notes`)} note
          where note.user_id = reservation.user_id and note.voided_at is null) as "hasFollowUpHistory",
        array(select distinct request.type from ${sql.table(`${schema}.requests`)} request
          where request.reservation_id = reservation.id and request.reservation_revision = reservation.revision
            and request.status = 'on_hold' and request.type in ('admin_approval', 'instructor_endorsement')
            and (${approvalHoldActive(schema, asOf)})) as reviews
      from ${sql.table(`${schema}.reservations`)} reservation
      join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
      join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
      join ${sql.table(`${schema}.activities`)} activity on activity.id = rule.activity_id
      join public.users owner on owner.id = reservation.user_id
      ${practiceAttendanceProjection(schema)}
      ${practiceDecisionJoin(schema)}
      where slot.date between ${date}::date and ${dateTo}::date
      order by slot.date, slot.start_time, slot.end_time, activity.name, reservation.id
    `.execute(transaction);
    await sql`
      insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, result, detail, created_at)
      values (${actor}, 'reservation.agenda_read', 'reservation', 'success',
        jsonb_build_object('scope', 'laboratory_agenda', 'date', ${date}::text, 'to', ${dateTo}::text), ${asOf})
    `.execute(transaction);
    return rows;
  }

  // Active offer, protected booking windows and maintenance blocks in the agenda.
  async listAgendaContext(transaction: ReservationTransaction, lab: Laboratory, from: string, to: string, asOf: Date) {
    const schema = lab.schema_name;
    const capacity = lab.max_capacity;
    const { rows: occupancy } = await sql<AgendaOccupancy>`
      with agenda_slots as (
        select distinct slot.date, slot.start_time, slot.end_time
        from ${sql.table(`${schema}.time_slots`)} slot
        where slot.is_active and slot.date between ${from}::date and ${to}::date
      ), occupied as (
        select slot.date, slot.start_time, slot.end_time,
          coalesce(reservation.registered_attendees, ${capacity}::integer) as people
        from ${sql.table(`${schema}.reservations`)} reservation
        join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
        where slot.date between ${from}::date and ${to}::date
          and (reservation.status in ('confirmed', 'in_progress') or (${approvalHoldActive(schema, asOf)}))
      ), windows as (
        select date, start_time, end_time from agenda_slots
        union
        select date, start_time, end_time from occupied
      )
      select (agenda_slot.date + agenda_slot.start_time) at time zone ${laboratoryTimeZone} as "startsAt",
        (agenda_slot.date + agenda_slot.end_time) at time zone ${laboratoryTimeZone} as "endsAt",
        coalesce(peak.people, 0)::integer as people, ${capacity}::integer as capacity
      from windows agenda_slot
      left join lateral (
        -- Peak load: the highest simultaneous attendance reached inside the slot window.
        select max(load.people) as people from (
          select (select sum(other.people) from occupied other
            where other.date = overlapping.date
              and other.start_time <= greatest(agenda_slot.start_time, overlapping.start_time)
              and other.end_time > greatest(agenda_slot.start_time, overlapping.start_time)) as people
          from occupied overlapping
          where overlapping.date = agenda_slot.date
            and overlapping.start_time < agenda_slot.end_time and overlapping.end_time > agenda_slot.start_time
        ) load
      ) peak on true
      order by agenda_slot.date, agenda_slot.start_time, agenda_slot.end_time
    `.execute(transaction);
    const { rows: blocks } = await sql<AgendaBlock>`
      select block.id::text as id, block.activity_id::text as "activityId", activity.name as "activityName",
        block.start_date as "startsAt", block.end_date as "endsAt", block.reason, block.status
      from ${sql.table(`${schema}.blocks`)} block
      left join ${sql.table(`${schema}.activities`)} activity on activity.id = block.activity_id
      where block.status in ('scheduled', 'in_progress')
        and block.start_date < ((${to}::date + 1)::timestamp at time zone ${laboratoryTimeZone})
        and block.end_date > (${from}::date::timestamp at time zone ${laboratoryTimeZone})
      order by block.start_date, block.id
    `.execute(transaction);
    return { capacity, occupancy, blocks };
  }

  async slot(transaction: ReservationTransaction, schema: string, input: ReservationInput) {
    const { rows: [slot] } = await sql<{
      ruleId: string; activityName: string; startsAt: Date; endsAt: Date; date: string; min: number; max: number;
      requiresTraining: boolean; training: boolean; adminApproval: boolean; activityActive: boolean;
      minBookingNoticeMinutes: number; maxBookingNoticeMinutes: number;
      instructorEndorsement: boolean; instructorId: string | null;
      cancellationNoticeMinutes: number; rescheduleNoticeMinutes: number;
    }>`
      select rule.id::text as "ruleId", activity.name as "activityName", to_char(slot.date, 'YYYY-MM-DD') as date,
        (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} as "startsAt",
        (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as "endsAt",
        rule.min_participants as min, rule.max_participants as max,
        rule.cancellation_notice_minutes as "cancellationNoticeMinutes",
        rule.reschedule_notice_minutes as "rescheduleNoticeMinutes",
        rule.requires_training as "requiresTraining", activity.type = 'training' as training,
        activity.is_active as "activityActive", rule.min_booking_notice_minutes as "minBookingNoticeMinutes",
        rule.max_booking_notice_minutes as "maxBookingNoticeMinutes",
        rule.requires_admin_approval as "adminApproval",
        rule.requires_instructor_endorsement as "instructorEndorsement", instructor.id::text as "instructorId"
      from ${sql.table(`${schema}.time_slots`)} slot
      join ${sql.table(`${schema}.activity_rules`)} slot_rule on slot_rule.id = slot.activity_rule_id
      join ${sql.table(`${schema}.activities`)} activity on activity.id = slot_rule.activity_id
      join lateral (
        select * from ${sql.table(`${schema}.activity_rules`)}
        where activity_id = activity.id order by version desc limit 1
      ) rule on true
      left join public.users instructor on instructor.id = rule.instructor_id and instructor.is_active
        and instructor.role_id = (select id from public.roles where name = ${INSTRUCTOR_ROLE_NAME})
      where slot.id = ${input.timeSlotId} and activity.id = ${input.activityId}
    `.execute(transaction);
    return slot;
  }

  async hasOverlap(transaction: ReservationTransaction, userId: string, date: string, startsAt: Date, endsAt: Date, now: Date, exclude?: { schema: string; id: string }) {
    const { rows: laboratories } = await sql<{ schema_name: string }>`
      select schema_name from public.laboratories
    `.execute(transaction);
    for (const { schema_name: schema } of laboratories) {
      const { rows } = await sql`
        select 1 from ${sql.table(`${schema}.reservations`)} reservation
        join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
        where reservation.user_id = ${userId} and slot.date = ${date}
          and reservation.id is distinct from ${exclude?.schema === schema ? exclude.id : null}::bigint
          and (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} < ${endsAt}
          and (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} > ${startsAt}
          and (reservation.status in ('confirmed', 'in_progress') or (${approvalHoldActive(schema, now)}))
        limit 1
      `.execute(transaction);
      if (rows.length) return true;
    }
    return false;
  }

  async dailyCount(transaction: ReservationTransaction, schema: string, userId: string, date: string, now: Date,
    excludeId?: string, excludeWaitlistId?: string) {
    const { rows: [row] } = await sql<{ count: number }>`
      select ${dailyReservationCount(schema, userId, date, now, excludeId, excludeWaitlistId)} as count
    `.execute(transaction);
    return row.count;
  }

  async hasActiveWaitlist(transaction: ReservationTransaction, schema: string, userId: string, timeSlotId: string, now: Date,
    excludeWaitlistId?: string) {
    const { rows } = await sql`
      select 1 from ${waitlistFrom(schema)}
      where entry.student_id = ${userId} and slot.id = ${timeSlotId} and ${slotStartsAt()} > ${now} and ${waitingForSlot}
        and entry.id is distinct from ${excludeWaitlistId ?? null}::bigint
      limit 1
    `.execute(transaction);
    return rows.length > 0;
  }

  async find(transaction: ReservationTransaction, lab: Laboratory, filter: { id: string; userId?: string } | { operationId: string; userId: string }) {
    const schema = lab.schema_name;
    const locator = "id" in filter ? sql`reservation.id = ${filter.id}` : sql`reservation.operation_id = ${filter.operationId}`;
    const { rows: [row] } = await sql<ReservationReceipt & {
      operationPayload: string | null; revision: number; ownerId: string; ownerRole: string;
      reservationType: string; approvalDeadline: Date;
    }>`
      select reservation.id::text as id, reservation.reference, reservation.revision,
        (reservation.training_reservation_id is not null and prerequisite.status = 'pending_approval') as "trainingPending",
        ${practiceDecisionProjection} as "practiceDecision",
        case when reservation.status in ('pending_approval', 'pending_training_approval')
          and ${approvalDeadline(schema)} <= statement_timestamp()
          then 'expired' else reservation.status end as status,
        reservation.user_id::text as "ownerId", role.name as "ownerRole", reservation.type as "reservationType",
        ${approvalDeadline(schema)} as "approvalDeadline", reservation.course_group as "courseGroup",
        reservation.cancellation_reason as "outcomeReason",
        reservation.operation_payload as "operationPayload",
        reservation.created_at as "requestedAt", reservation.confirmed_at as "confirmedAt",
        reservation.approval_expires_at as "approvalExpiresAt",
        reservation.cancellation_deadline as "cancellationDeadline", reservation.reschedule_deadline as "rescheduleDeadline",
        reservation.registered_attendees as attendees, activity.id::text as "activityId",
        activity.name as "activityName", ${lab.name}::text as "laboratoryName", slot.id::text as "timeSlotId",
        (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} as "startsAt",
        (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as "endsAt",
        array(select request.type from ${sql.table(`${schema}.requests`)} request
          where request.reservation_id = reservation.id and request.reservation_revision = reservation.revision and request.status = 'on_hold'
            and request.type in ('admin_approval', 'instructor_endorsement') order by request.type)::text[] as reviews
      from ${sql.table(`${schema}.reservations`)} reservation
      join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
      join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
      join ${sql.table(`${schema}.activities`)} activity on activity.id = rule.activity_id
      join public.users owner on owner.id = reservation.user_id
      left join ${sql.table(`${schema}.reservations`)} prerequisite on prerequisite.id = reservation.training_reservation_id
      join public.roles role on role.id = owner.role_id
      ${practiceDecisionJoin(schema)}
      where ${locator} and (${filter.userId ?? null}::bigint is null or reservation.user_id = ${filter.userId ?? null})
    `.execute(transaction);
    return row;
  }

  async insert(transaction: ReservationTransaction, schema: string, userId: string, operation: {
    id: string; payload: string; reference: string;
  }, summary: ReservationSummary, now: Date, approvalExpiresAt: Date | null, ruleId: string,
    allocation?: { groupId: string | null; legacyReservationId: string | null },
    training?: { reservationId?: string; isTraining: boolean }) {
    const confirmedAt = approvalExpiresAt ? null : now;
    const status = approvalExpiresAt ? "pending_approval" : "confirmed";
    const reservations = sql.table(`${schema}.reservations`);
    const { rows: [row] } = allocation?.legacyReservationId ? await sql<{ id: string; revision: number; reference: string }>`
      update ${reservations} set time_slot_id = ${summary.timeSlotId}, registered_attendees = ${summary.attendees},
        status = ${status}, confirmed_at = ${confirmedAt}, approval_expires_at = ${approvalExpiresAt}, booking_rule_id = ${ruleId},
        cancellation_deadline = ${summary.cancellationDeadline}, reschedule_deadline = ${summary.rescheduleDeadline},
        reference = coalesce(reference, ${operation.reference}), waitlist_group_id = ${allocation.groupId}, qr_code_hash = null
      where id = ${allocation.legacyReservationId} and user_id = ${userId} and status = 'pending_spot_availability'
      returning id::text, revision, reference
    `.execute(transaction) : await sql<{ id: string; revision: number; reference: string }>`
      insert into ${reservations}
        (user_id, time_slot_id, registered_attendees, status, created_at, updated_at, confirmed_at,
         approval_expires_at, cancellation_deadline, reschedule_deadline, operation_id, operation_payload, reference, type, course_group, waitlist_group_id, training_reservation_id, booking_rule_id)
      values (${userId}, ${summary.timeSlotId}, ${summary.attendees}, ${status},
        ${now}, ${now}, ${confirmedAt}, ${approvalExpiresAt},
        ${summary.cancellationDeadline}, ${summary.rescheduleDeadline}, ${operation.id}, ${operation.payload}, ${operation.reference},
        ${training?.isTraining ? "training" : summary.courseGroup ? "teaching_practice" : "normal"}, ${summary.courseGroup ?? null},
        ${allocation?.groupId ?? null}, ${training?.reservationId ?? null}, ${ruleId})
      returning id::text, revision, reference
    `.execute(transaction);
    if (!row) throw new Error("The legacy waitlist reservation could not be converted.");
    if (!approvalExpiresAt) await issueReservationCredential(transaction, schema, row.id, row.revision);
    return row;
  }

  async findRescheduling<Result>(transaction: ReservationTransaction, schema: string, id: string, operationId: string) {
    const { rows: [row] } = await sql<{ previewToken: string; targetSlotId: string; actorId: string; result: Result }>`
      select preview_token as "previewToken", target_slot_id::text as "targetSlotId", actor_id::text as "actorId", result
      from ${sql.table(`${schema}.reservation_reschedulings`)}
      where reservation_id = ${id} and operation_id = ${operationId}
    `.execute(transaction);
    return row;
  }

  async recordRescheduling(transaction: ReservationTransaction, schema: string, source: ReservationReceipt & { ownerId: string },
    summary: ReservationSummary, operation: { id: string; previewToken: string; result: object }, actor: string,
    revision: number, now: Date, expires: Date | null, late: boolean, cause?: ReschedulingCause) {
    await this.closeOpenReviews(transaction, schema, source.id, revision - 1, now);
    await sql`
      insert into ${sql.table(`${schema}.reservation_reschedulings`)}
        (reservation_id, operation_id, revision, actor_id, previous_slot_id, target_slot_id, previous_approval_expires_at,
         preview_token, result, created_at)
      values (${source.id}, ${operation.id}, ${revision}, ${actor}, ${source.timeSlotId}, ${summary.timeSlotId},
        ${source.approvalExpiresAt}, ${operation.previewToken}, ${JSON.stringify(operation.result)}::jsonb, ${now})
    `.execute(transaction);
    await sql`
      update ${sql.table(`${schema}.reservations`)}
      set time_slot_id = ${summary.timeSlotId}, revision = ${revision}, qr_code_hash = null, waitlist_group_id = null,
        status = ${expires ? "pending_approval" : "confirmed"}, approval_expires_at = ${expires},
        confirmed_at = ${expires ? null : now}, cancellation_deadline = ${summary.cancellationDeadline},
        reschedule_deadline = ${summary.rescheduleDeadline}
      where id = ${source.id}
    `.execute(transaction);
    if (!expires) await issueReservationCredential(transaction, schema, source.id, revision);
    await queueWaitlistRelease(transaction, schema, source.timeSlotId, now);
    await sql`
      insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result, detail, created_at)
      values (${actor}, 'reservation.rescheduled', 'reservation', ${source.id}, 'success',
        jsonb_build_object('previousSlotId', ${source.timeSlotId}::text, 'targetSlotId', ${summary.timeSlotId}::text,
          'revision', ${revision}::integer, 'late', ${late}::boolean, 'cause', ${cause ?? "requester"}::text), ${now})
    `.execute(transaction);
    if (late) {
      await sql`
        insert into ${sql.table(`${schema}.infractions`)} (user_id, reservation_id, type, created_at)
        values (${source.ownerId}, ${source.id}, 'late_reschedule', ${now})
      `.execute(transaction);
      if (!cause) {
        await this.notify(transaction, schema, source.ownerId, source.id, "La reprogramación fue tardía y cuenta como incumplimiento.", now);
      }
    }
  }

  async findCancellation(transaction: ReservationTransaction, schema: string, id: string, userId?: string, groupsOnly = false) {
    const { rows: [reservation] } = await sql<{
      status: string;
      startsAt: Date;
      approvalDeadline: Date;
      revision: number;
      cancellationDeadline: Date | null;
      cancellationType: CancellationType | null;
      cancelledAt: Date | null;
      reason: string | null;
      training: boolean;
    }>`
      select reservation.type = 'training' as training, reservation.status, reservation.revision, (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} as "startsAt",
        ${approvalDeadline(schema)} as "approvalDeadline",
        reservation.cancellation_deadline as "cancellationDeadline",
        reservation.cancellation_type as "cancellationType", reservation.cancelled_at as "cancelledAt",
        reservation.cancellation_reason as reason
      from ${sql.table(`${schema}.reservations`)} reservation
      join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
      where reservation.id = ${id} and (${userId ?? null}::bigint is null or reservation.user_id = ${userId ?? null})
        and (${!groupsOnly} or reservation.type = 'teaching_practice')
    `.execute(transaction);
    return reservation;
  }

  async closeOpenReviews(transaction: ReservationTransaction, schema: string, id: string, revision: number, now: Date) {
    await sql`
      update ${sql.table(`${schema}.requests`)} set status = 'completed', updated_at = ${now}
      where reservation_id = ${id} and reservation_revision = ${revision}
        and status = 'on_hold' and type in ('admin_approval', 'instructor_endorsement')
    `.execute(transaction);
  }

  async recordAdministrativeCancellation(transaction: ReservationTransaction, schema: string, id: string, actor: string,
    revision: number, reason: string, now: Date) {
    const { rows: [reservation] } = await sql<{ slotId: string }>`
      update ${sql.table(`${schema}.reservations`)}
      set status = 'cancelled_by_lab', qr_code_hash = null, cancelled_at = ${now}, cancellation_reason = ${reason}
      where id = ${id} and status <> 'cancelled_by_lab'
      returning time_slot_id::text as "slotId"
    `.execute(transaction);
    if (!reservation) return false;
    await queueWaitlistRelease(transaction, schema, reservation.slotId, now);
    await this.closeOpenReviews(transaction, schema, id, revision, now);
    await sql`
      insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result, detail, created_at)
      values (${actor}, 'reservation.cancelled_by_lab', 'reservation', ${id}, 'success',
        jsonb_build_object('reason', ${reason}::text, 'revision', ${revision}::integer), ${now})
    `.execute(transaction);
    return true;
  }

  async cancelDependentPractices(transaction: ReservationTransaction, schema: string, trainingId: string, now: Date, actor: string | null,
    exceptionalReason?: string,
  ) {
    const trainingUnavailable = "La capacitación asociada ya no está disponible.";
    const reason = exceptionalReason ?? trainingUnavailable;
    const { rows } = await sql<{ id: string; revision: number; userId: string; slotId: string; wasConfirmed: boolean }>`
      with linked as (
        select id, status from ${sql.table(`${schema}.reservations`)}
        where training_reservation_id = ${trainingId} and status in ('confirmed', 'pending_approval', 'pending_training_approval')
      )
      update ${sql.table(`${schema}.reservations`)} practice
      set status = 'cancelled_by_lab', cancelled_at = ${now}, cancellation_reason = ${reason}, qr_code_hash = null
      from linked where practice.id = linked.id
      returning practice.id::text, practice.revision, practice.user_id::text as "userId",
        practice.time_slot_id::text as "slotId", linked.status = 'confirmed' as "wasConfirmed"
    `.execute(transaction);
    for (const practice of rows) {
      await this.closeOpenReviews(transaction, schema, practice.id, practice.revision, now);
      await queueWaitlistRelease(transaction, schema, practice.slotId, now);
      await this.audit(transaction, schema, actor, practice.id, "reservation.cancelled_with_training");
      await this.notify(transaction, schema, practice.userId, practice.id,
        `Su reserva de práctica se canceló porque la capacitación asociada ya no está disponible.${exceptionalReason ? " " + exceptionalReason : ""}`, now);
    }
    return { reason, rows };
  }

  async notify(transaction: ReservationTransaction, schema: string, userId: string, id: string, message: string, now: Date) {
    await sql`
      insert into ${sql.table(`${schema}.notifications`)} (user_id, reservation_id, message, created_at)
      values (${userId}, ${id}, ${message}, ${now})
    `.execute(transaction);
  }

  async recordCancellation(transaction: ReservationTransaction, schema: string, id: string, userId: string,
    type: CancellationType, cancelledAt: Date, deadline: Date) {
    const { rows: [reservation] } = await sql<{ slotId: string }>`
      update ${sql.table(`${schema}.reservations`)}
      set status = 'cancelled_by_user', qr_code_hash = null, cancellation_type = ${type},
        cancelled_at = ${cancelledAt}, cancellation_deadline = ${deadline}
      where id = ${id} and user_id = ${userId}
      returning time_slot_id::text as "slotId"
    `.execute(transaction);
    await queueWaitlistRelease(transaction, schema, reservation.slotId, cancelledAt);
    await sql`
      update ${sql.table(`${schema}.requests`)} set status = 'completed'
      where reservation_id = ${id} and reservation_revision = (select revision from ${sql.table(`${schema}.reservations`)} where id = ${id})
        and status = 'on_hold' and type in ('admin_approval', 'instructor_endorsement')
    `.execute(transaction);
    await sql`
      insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result, detail, created_at)
      values (${userId}, 'reservation.cancelled_by_user', 'reservation', ${id}, 'success',
        jsonb_build_object('cancellationType', ${type}::text), ${cancelledAt})
    `.execute(transaction);
    if (type === "late") {
      await sql`
        insert into ${sql.table(`${schema}.infractions`)} (user_id, reservation_id, type, created_at)
        values (${userId}, ${id}, 'late_cancellation', ${cancelledAt})
      `.execute(transaction);
      await sql`
        insert into ${sql.table(`${schema}.notifications`)} (user_id, reservation_id, message, created_at)
        values (${userId}, ${id}, 'Su reserva quedó cancelada. La cancelación fue tardía y cuenta como incumplimiento.', ${cancelledAt})
      `.execute(transaction);
    }
  }

  async requestReview(transaction: ReservationTransaction, schema: string, reservationId: string, recipientId: string, type: ReviewType, now: Date, revision = 0) {
    const { rows: [request] } = await sql<{ id: string }>`
      insert into ${sql.table(`${schema}.requests`)} (reservation_id, recipient_id, type, created_at, updated_at, reservation_revision)
      values (${reservationId}, ${recipientId}, ${type}, ${now}, ${now}, ${revision}) returning id::text as id
    `.execute(transaction);
    await sql`
      insert into ${sql.table(`${schema}.notifications`)} (user_id, message, request_id, reservation_id)
      values (${recipientId}, ${"Tiene una solicitud de reserva pendiente de revisión."}, ${request.id}, ${reservationId})
    `.execute(transaction);
  }

  async audit(transaction: ReservationTransaction, schema: string, actor: string | null, id: string, action: string) {
    await sql`
      insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result)
      values (${actor}, ${action}, 'reservation', ${id}, 'success')
    `.execute(transaction);
  }

  async expirePending(enqueue: (transaction: ReservationTransaction, schema: string, id: string, reason: string, dependent?: boolean) => Promise<void>) {
    const { rows: laboratories } = await sql<{ id: string; schema_name: string }>`
      select id::text as id, schema_name from public.laboratories
    `.execute(this.database.db);
    for (const { id, schema_name: schema } of laboratories) {
      await this.transaction(async (transaction) => {
        await this.laboratory(transaction, id, true);
        const now = await this.clock(transaction);
        const { rows } = await sql<{ id: string; user_id: string; slotId: string }>`
          update ${sql.table(`${schema}.reservations`)} reservation
          set status = 'expired', qr_code_hash = null
          from ${sql.table(`${schema}.time_slots`)} slot
          where slot.id = reservation.time_slot_id and reservation.status in ('pending_approval', 'pending_training_approval')
            and ${approvalDeadline(schema)} <= ${now}
          returning reservation.id::text as id, reservation.user_id::text as user_id, reservation.time_slot_id::text as "slotId"
        `.execute(transaction);
        for (const reservation of rows) {
          await queueWaitlistRelease(transaction, schema, reservation.slotId, now);
          await sql`
            update ${sql.table(`${schema}.requests`)} set status = 'completed', updated_at = statement_timestamp()
            where reservation_id = ${reservation.id}
              and reservation_revision = (select revision from ${sql.table(`${schema}.reservations`)} where id = ${reservation.id})
              and status = 'on_hold'
              and type in ('admin_approval', 'instructor_endorsement')
          `.execute(transaction);
          const related = await this.cancelDependentPractices(transaction, schema, reservation.id, now, null);
          for (const practice of related.rows) await enqueue(transaction, schema, practice.id, related.reason, true);
          await enqueue(transaction, schema, reservation.id, "Venció el plazo de aprobación.");
          await this.audit(transaction, schema, null, reservation.id, "reservation.expired");
          await sql`
            insert into ${sql.table(`${schema}.notifications`)} (user_id, message, reservation_id)
            values (${reservation.user_id}, ${"Su solicitud de reserva se canceló porque venció el plazo de aprobación."}, ${reservation.id})
          `.execute(transaction);
        }
      });
    }
  }
}
