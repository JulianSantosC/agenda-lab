import { Injectable } from "@nestjs/common";
import { type Transaction, sql } from "kysely";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { FollowUpRepository } from "../../follow-up/persistence/follow-up.repository";
import { dailyReservationCount } from "../../reservations/persistence/daily-reservation-count";
import type { AvailabilityQuery, AvailableSlot, BookingContext } from "../domain/availability.service";
import { WeeklyScheduleRepository } from "./weekly-schedule.repository";
import { approvalHoldActive, laboratoryTimeZone } from "./booking-times";

export { approvalDeadline, approvalHoldActive, laboratoryTimeZone } from "./booking-times";

interface Laboratory {
  schema_name: string;
  max_capacity: number;
}

interface AvailableSlotRow extends AvailableSlot {
  localDate: string;
}

@Injectable()
export class AvailabilityRepository {
  constructor(private readonly database: DatabaseService, private readonly followUp: FollowUpRepository,
    private readonly schedules: WeeklyScheduleRepository) {}

  findBookableSlots({ laboratoryId, ...query }: AvailabilityQuery): Promise<{ rows: AvailableSlotRow[]; booking?: BookingContext }> {
    return this.database.db.transaction()
      .execute(async (transaction) => {
        const { rows: [laboratory] } = await sql<Laboratory & { dailyLimit: number }>`
          select schema_name, max_capacity, daily_reservation_limit as "dailyLimit"
          from public.laboratories
          where id = ${laboratoryId} and status = 'active' and max_capacity > 0
          for no key update
        `.execute(transaction);
        if (!laboratory) return { rows: [] };

        const { rows: [clock] } = await sql<{ now: Date }>`select clock_timestamp() as now`.execute(transaction);
        const { studentId, activityId } = query;
        await this.schedules.materialize(transaction, laboratory.schema_name, clock.now, query.from, query.to, activityId, true);
        if (!studentId) return { rows: await this.findSlots(transaction, laboratory, query, clock.now) };

        const schema = laboratory.schema_name;
        const { rows: [activity] } = await sql<{ active: boolean; trainingRequired: boolean }>`
          select activity.is_active as active, ((activity.type = 'training' and not exists (
              select 1 from ${sql.table(`${schema}.activities`)} practice
              where practice.id = activity.training_for_activity_id and practice.is_active
            )) or (rule.requires_training is true and not exists (
              select 1 from ${sql.table(`${schema}.activities`)} training
              where training.training_for_activity_id = activity.id and training.is_active))) as "trainingRequired"
          from ${sql.table(`${schema}.activities`)} activity
          left join lateral (
            select requires_training from ${sql.table(`${schema}.activity_rules`)}
            where activity_id = activity.id order by version desc limit 1
          ) rule on true
          where activity.id = ${activityId}
        `.execute(transaction);
        if (!activity) return { rows: [] };
        const activityReason = !activity.active ? "activity_inactive" : activity.trainingRequired ? "training_required" : null;
        if (activityReason) return { rows: [], booking: { activityReason, dailyLimit: null, requiresFollowUpReview: false } };

        const rows = await this.findSlots(transaction, laboratory, query, clock.now, undefined, undefined, false, laboratory.dailyLimit);
        const requiresFollowUpReview = Boolean(await this.followUp.availableNote(transaction, schema, studentId, clock.now));
        await sql`
          insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result, detail, created_at)
          values (${studentId}, 'availability.booking_context_read', 'activity', ${activityId}, 'success', '{"scope":"own"}', ${clock.now})
        `.execute(transaction);
        return { rows, booking: { activityReason, dailyLimit: laboratory.dailyLimit, requiresFollowUpReview } };
      });
  }

  async findSlots(
    transaction: Transaction<Record<never, never>>, laboratory: Laboratory,
    { activityId, from, to, attendees, includeWaitlist = false, studentId }: Omit<AvailabilityQuery, "laboratoryId">,
    asOf: Date, timeSlotId?: string, exclude?: { id: string; timeSlotId: string }, includeFullSlot = false, dailyLimit?: number,
  ): Promise<AvailableSlotRow[]> {
        const { schema_name: schema, max_capacity: capacity } = laboratory;
        const activities = sql.table(`${schema}.activities`);
        const rules = sql.table(`${schema}.activity_rules`);
        const slots = sql.table(`${schema}.time_slots`);
        const blocks = sql.table(`${schema}.blocks`);
        const reservations = sql.table(`${schema}.reservations`);
        const explain = studentId !== undefined;
        const dailyLimitReached = studentId && dailyLimit !== undefined
          ? sql`${dailyReservationCount(schema, studentId, sql`scheduled.date`, asOf)} >= ${dailyLimit}::integer`
          : sql`false`;
        const { rows } = await sql<AvailableSlotRow>`
          with current_rules as (
            select rules.activity_id, rules.min_participants, rules.max_participants, activity.type,
              rules.min_booking_notice_minutes, rules.max_booking_notice_minutes,
              coalesce(${attendees ?? null}::integer, rules.min_participants) as group_size
            from ${rules} rules
            join ${activities} activity on activity.id = rules.activity_id
            where activity.id = ${activityId} and activity.is_active
            order by rules.version desc
            limit 1
          ), scheduled as (
            select slot.id, slot.date,
              case when rule.type = 'training' then least(slot.slot_limit, rule.max_participants)
                else slot.slot_limit end as slot_limit,
              rule.group_size, rule.min_participants, rule.max_participants,
              slot.start_time, slot.end_time, times.starts_at, times.ends_at,
              case when times.starts_at < ${asOf}::timestamptz + rule.min_booking_notice_minutes * interval '1 minute'
                then 'minimum_notice'
                when times.starts_at > ${asOf}::timestamptz + rule.max_booking_notice_minutes * interval '1 minute'
                then 'maximum_notice' end as notice_reason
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
              and (${explain} or not ${includeWaitlist} or greatest(rule.min_participants, rule.group_size) <= ${capacity}::integer)
              and times.starts_at >= ${from}
              and times.starts_at >= ${asOf}
              and (times.starts_at <= ${asOf}::timestamptz + rule.max_booking_notice_minutes * interval '1 minute'
                or (${explain} and times.starts_at < ${to}))
              and not exists (
                select 1 from ${blocks} block
                where (block.activity_id is null or block.activity_id = rule.activity_id)
                  and block.status in ('scheduled', 'in_progress')
                  and block.start_date < times.ends_at and block.end_date > times.starts_at
              )
          ), daily_use as (
            select scheduled.date, ${dailyLimitReached} as limit_reached
            from (select distinct date from scheduled where notice_reason is null) scheduled
          ), candidates as (
            select scheduled.*, case when notice_reason is not null then notice_reason
              when daily_use.limit_reached then 'daily_reservation_limit'
              when ${explain} and greatest(min_participants, group_size) > ${capacity}::integer
                then 'insufficient_capacity' end as unavailable_reason
            from scheduled left join daily_use using (date)
          ), occupied as (
            select slot.date, slot.start_time, slot.end_time,
              sum(coalesce(reservation.registered_attendees, ${capacity}::integer)) as people,
              (rule.activity_id = ${activityId})::integer as activity_uses
            from ${slots} slot
            join ${rules} rule on rule.id = slot.activity_rule_id
            join ${reservations} reservation on reservation.time_slot_id = slot.id
            where slot.date in (select date from candidates where unavailable_reason is null)
              and reservation.id is distinct from ${exclude?.id ?? null}::bigint
              and (
                reservation.status in ('confirmed', 'in_progress')
                or (${approvalHoldActive(schema, asOf)})
              )
            group by slot.date, slot.start_time, slot.end_time, rule.activity_id,
              reservation.waitlist_group_id, case when reservation.waitlist_group_id is null then reservation.id end
          ), bookable as (
            select candidate.id, candidate.date, candidate.starts_at, candidate.ends_at,
              coalesce(candidate.unavailable_reason, case when ${explain} and not ${includeWaitlist}
                and (${capacity}::integer - peak.people < candidate.group_size or peak.activity_uses >= candidate.slot_limit)
                then 'insufficient_capacity' end) as unavailable_reason,
              case when not ${includeWaitlist} or candidate.unavailable_reason is not null then null
                when peak.activity_uses >= candidate.slot_limit or ${capacity}::integer - peak.people < candidate.group_size then 'availability'
                when candidate.group_size < candidate.min_participants then 'incomplete_minimum' end as waitlist_type,
              case when candidate.unavailable_reason is not null or peak.activity_uses >= candidate.slot_limit then 0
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
            where (candidate.unavailable_reason is null and (${explain} or ${includeWaitlist} or ${includeFullSlot}
                or (${capacity}::integer - peak.people >= candidate.group_size and peak.activity_uses < candidate.slot_limit)))
              or (${explain} and candidate.unavailable_reason is not null and candidate.starts_at < ${to})
          )
          select id::text as id, starts_at as "startsAt", ends_at as "endsAt",
            available_attendees::integer as "availableAttendees", waitlist_type as "waitlistType", unavailable_reason as "unavailableReason",
            to_char(date, 'YYYY-MM-DD') as "localDate"
          from bookable
          where starts_at < ${to} or id = (
            select id from bookable where starts_at >= ${to} and unavailable_reason is null order by starts_at, id limit 1
          )
          order by bookable.starts_at, bookable.id
        `.execute(transaction);
        return rows;
  }
}
