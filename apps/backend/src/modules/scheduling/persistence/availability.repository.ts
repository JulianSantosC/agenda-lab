import { Injectable } from "@nestjs/common";
import { type Transaction, sql } from "kysely";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import type { AvailabilityQuery, AvailableSlot } from "../domain/availability.service";

interface Laboratory {
  schema_name: string;
  max_capacity: number;
}

interface AvailableSlotRow extends AvailableSlot {
  localDate: string;
}

export const laboratoryTimeZone = "America/Bogota";

export function approvalDeadline(schema: string) {
  return sql`least((slot.date + slot.start_time) at time zone ${laboratoryTimeZone},
    coalesce(reservation.approval_expires_at, coalesce((
      select min(request.created_at) from ${sql.table(`${schema}.requests`)} request
      where request.reservation_id = reservation.id and request.reservation_revision = reservation.revision
        and request.type in ('admin_approval', 'instructor_endorsement')
    ), reservation.created_at) + interval '24 hours'))`;
}

export function approvalHoldActive(schema: string, asOf: Date) {
  return sql`reservation.status in ('pending_approval', 'pending_training_approval')
    and ${asOf} < ${approvalDeadline(schema)}`;
}

@Injectable()
export class AvailabilityRepository {
  constructor(private readonly database: DatabaseService) {}

  findBookableSlots({ laboratoryId, activityId, from, to, attendees, includeWaitlist }: AvailabilityQuery): Promise<AvailableSlotRow[]> {
    return this.database.db.transaction()
      .setIsolationLevel("repeatable read")
      .setAccessMode("read only")
      .execute(async (transaction) => {
        const { rows: [laboratory] } = await sql<Laboratory>`
          select schema_name, max_capacity
          from public.laboratories
          where id = ${laboratoryId} and status = 'active' and max_capacity > 0
        `.execute(transaction);
        if (!laboratory) return [];

        const { rows: [clock] } = await sql<{ now: Date }>`select now()`.execute(transaction);
        return this.findSlots(transaction, laboratory, { activityId, from, to, attendees, includeWaitlist }, clock.now);
      });
  }

  async findSlots(
    transaction: Transaction<Record<never, never>>, laboratory: Laboratory,
    { activityId, from, to, attendees, includeWaitlist = false }: Omit<AvailabilityQuery, "laboratoryId">,
    asOf: Date, timeSlotId?: string, exclude?: { id: string; timeSlotId: string }, includeFullSlot = false,
  ): Promise<AvailableSlotRow[]> {
        const { schema_name: schema, max_capacity: capacity } = laboratory;
        const activities = sql.table(`${schema}.activities`);
        const rules = sql.table(`${schema}.activity_rules`);
        const slots = sql.table(`${schema}.time_slots`);
        const blocks = sql.table(`${schema}.blocks`);
        const reservations = sql.table(`${schema}.reservations`);
        const { rows } = await sql<AvailableSlotRow>`
          with current_rules as (
            select rules.activity_id, rules.min_participants, rules.max_participants,
              rules.min_booking_notice_minutes, rules.max_booking_notice_minutes,
              coalesce(${attendees ?? null}::integer, rules.min_participants) as group_size
            from ${rules} rules
            join ${activities} activity on activity.id = rules.activity_id
            where activity.id = ${activityId} and activity.is_active
            order by rules.version desc
            limit 1
          ), candidates as (
            select slot.id, slot.date, slot_limit, rule.group_size, rule.min_participants, rule.max_participants,
              slot.start_time, slot.end_time, times.starts_at, times.ends_at
            from ${slots} slot
            join ${rules} slot_rule on slot_rule.id = slot.activity_rule_id
            join current_rules rule on rule.activity_id = slot_rule.activity_id
            cross join lateral (
              select (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} as starts_at,
                     (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as ends_at
            ) times
            where slot.is_active and slot.id is distinct from ${exclude?.timeSlotId ?? null}::bigint
              and (${timeSlotId ?? null}::bigint is null or slot.id = ${timeSlotId ?? null}::bigint)
              and rule.group_size between (case when ${includeWaitlist} then 1 else rule.min_participants end) and rule.max_participants
              and (not ${includeWaitlist} or greatest(rule.min_participants, rule.group_size) <= ${capacity}::integer)
              and times.starts_at >= ${from}
              and times.starts_at > ${asOf}
              and times.starts_at >= ${asOf}::timestamptz + rule.min_booking_notice_minutes * interval '1 minute'
              and times.starts_at <= ${asOf}::timestamptz + rule.max_booking_notice_minutes * interval '1 minute'
              and not exists (
                select 1 from ${blocks} block
                where (block.activity_id is null or block.activity_id = rule.activity_id)
                  and block.status in ('scheduled', 'in_progress')
                  and block.start_date < times.ends_at and block.end_date > times.starts_at
              )
          ), occupied as (
            select slot.date, slot.start_time, slot.end_time,
              sum(coalesce(reservation.registered_attendees, ${capacity}::integer)) as people,
              (rule.activity_id = ${activityId})::integer as activity_uses
            from ${slots} slot
            join ${rules} rule on rule.id = slot.activity_rule_id
            join ${reservations} reservation on reservation.time_slot_id = slot.id
            where slot.date in (select date from candidates)
              and reservation.id is distinct from ${exclude?.id ?? null}::bigint
              and (
                reservation.status in ('confirmed', 'in_progress')
                or (${approvalHoldActive(schema, asOf)})
              )
            group by slot.date, slot.start_time, slot.end_time, rule.activity_id,
              reservation.waitlist_group_id, case when reservation.waitlist_group_id is null then reservation.id end
          ), bookable as (
            select candidate.id, candidate.date, candidate.starts_at, candidate.ends_at,
              case when not ${includeWaitlist} then null
                when peak.activity_uses >= candidate.slot_limit or ${capacity}::integer - peak.people < candidate.group_size then 'availability'
                when candidate.group_size < candidate.min_participants then 'incomplete_minimum' end as waitlist_type,
              case when peak.activity_uses >= candidate.slot_limit then 0
                else greatest(0, least(candidate.max_participants, ${capacity}::integer - peak.people)) end as available_attendees
            from candidates candidate
            cross join lateral (
              with overlapping_reservations as (
                select greatest(candidate.start_time, start_time) as starts,
                       least(candidate.end_time, end_time) as ends, people, activity_uses
                from occupied
                where date = candidate.date
                  and start_time < candidate.end_time and end_time > candidate.start_time
              ), events as (
                select starts as event_time, people, activity_uses from overlapping_reservations
                union all
                select ends, -people, -activity_uses from overlapping_reservations
              ), occupancy as (
                -- Combine arrivals and departures at the same time before computing peaks.
                select sum(sum(people)) over (order by event_time) as people,
                       sum(sum(activity_uses)) over (order by event_time) as activity_uses
                from events
                group by event_time
              )
              select coalesce(max(people), 0) as people,
                     coalesce(max(activity_uses), 0) as activity_uses
              from occupancy
            ) peak
            where ${includeWaitlist} or ${includeFullSlot} or (${capacity}::integer - peak.people >= candidate.group_size
              and peak.activity_uses < candidate.slot_limit)
          )
          select id::text as id, starts_at as "startsAt", ends_at as "endsAt",
            available_attendees::integer as "availableAttendees", waitlist_type as "waitlistType",
            to_char(date, 'YYYY-MM-DD') as "localDate"
          from bookable
          where starts_at < ${to} or id = (
            select id from bookable where starts_at >= ${to} order by starts_at, id limit 1
          )
          order by bookable.starts_at, bookable.id
        `.execute(transaction);
        return rows;
  }
}
