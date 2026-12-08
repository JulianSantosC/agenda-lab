import { Injectable } from "@nestjs/common";
import { sql } from "kysely";
import type { WaitlistType } from "../../scheduling/domain/availability.service";
import { laboratoryTimeZone } from "../../scheduling/persistence/availability.repository";
import type { ReservationInput, ReservationTransaction } from "../../reservations/persistence/reservation.repository";
import { slotStartsAt, waitlistFrom, waitingForSlot } from "./waitlist-queries";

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
  acceptsOtherSlot: boolean;
  status: WaitlistStatus;
  position: number | null;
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
        select entry.id, entry.student_id, slot.id as slot_id, entry.type, entry.created_at, entry.operation_id,
          (${waitingForSlot} and ${slotStartsAt()} > ${now}) as active,
          case
            when ${waitingForSlot} then case when ${slotStartsAt()} <= ${now} then 'expired' else 'waiting' end
            when entry.status = 'cancelled' then 'withdrawn'
            when entry.status in ('expired', 'rejected') then entry.status
            when linked.status <> 'pending_spot_availability' then 'converted'
            else 'withdrawn'
          end as status,
          entry.accepts_other_slot, coalesce(entry.attendees, linked.registered_attendees) as attendees,
          ${slotStartsAt()} as starts_at, (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as ends_at,
          rule.activity_id, activity.name as activity_name
        from ${waitlistFrom(schema)}
        join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
        join ${sql.table(`${schema}.activities`)} activity on activity.id = rule.activity_id
      )
      select entry.id::text, ${lab.id}::text as "laboratoryId", ${lab.name}::text as "laboratoryName",
        entry.activity_id::text as "activityId", entry.activity_name as "activityName", entry.slot_id::text as "timeSlotId",
        entry.attendees, entry.starts_at as "startsAt", entry.ends_at as "endsAt", entry.created_at as "requestedAt",
        entry.type, entry.accepts_other_slot as "acceptsOtherSlot", entry.status,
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
