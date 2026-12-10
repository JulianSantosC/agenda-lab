import { Injectable } from "@nestjs/common";
import { sql, type QueryExecutorProvider } from "kysely";
import type { ScheduleDefinition } from "../domain/weekly-schedule";
import { approvalHoldActive, laboratoryTimeZone } from "./booking-times";

export interface SavedSchedule extends ScheduleDefinition {
  revision: number;
  ruleRevision: number;
  durationMinutes: number;
}

// The same membership test drives cancellation previews and slot retirement.
function matchesSchedule(schedule: ScheduleDefinition, duration: number) {
  return sql`not exists (
    select 1 from jsonb_to_recordset(${JSON.stringify(schedule.exceptions)}::jsonb) exception(date date)
    where exception.date = slot.date
  ) and exists (
    select 1 from jsonb_to_recordset(${JSON.stringify(schedule.blocks)}::jsonb) block(days jsonb, start integer, "end" integer)
    where block.days @> to_jsonb(extract(isodow from slot.date)::integer)
      and extract(epoch from slot.start_time) >= block.start * 60
      and extract(epoch from slot.end_time) <= block."end" * 60
      and slot.end_time - slot.start_time = make_interval(mins => ${duration})
      and mod(extract(epoch from slot.start_time)::numeric - block.start * 60, ${duration} * 60) = 0
  )`;
}

@Injectable()
export class WeeklyScheduleRepository {
  async read(tx: QueryExecutorProvider, schema: string, activityId: string) {
    const { rows: [row] } = await sql<SavedSchedule>`
      select coalesce(schedule.revision, 0) as revision, rule.version as "ruleRevision", rule.duration as "durationMinutes",
        coalesce(schedule.weekly_blocks, '[]') as blocks, coalesce(schedule.date_exceptions, '[]') as exceptions
      from ${sql.id(schema, "activity_rules")} rule
      left join ${sql.id(schema, "activity_schedules")} schedule using (activity_id)
      where rule.activity_id = ${activityId} order by rule.version desc limit 1
    `.execute(tx);
    return row;
  }

  async save(tx: QueryExecutorProvider, schema: string, activityId: string, schedule: SavedSchedule) {
    await sql`
      insert into ${sql.id(schema, "activity_schedules")} (activity_id, revision, weekly_blocks, date_exceptions)
      values (${activityId}, ${schedule.revision}, ${JSON.stringify(schedule.blocks)}::jsonb, ${JSON.stringify(schedule.exceptions)}::jsonb)
      on conflict (activity_id) do update set revision = excluded.revision,
        weekly_blocks = excluded.weekly_blocks, date_exceptions = excluded.date_exceptions
    `.execute(tx);
  }

  async audit(tx: QueryExecutorProvider, schema: string, actor: string, activityId: string, detail: Record<string, unknown>) {
    await sql`
      insert into ${sql.id(schema, "audit_logs")} (user_id, action, entity, entity_id, result, detail)
      values (${actor}, 'activity.schedule_updated', 'activity', ${activityId}, 'success', ${JSON.stringify(detail)}::jsonb)
    `.execute(tx);
  }

  async changeDuration(tx: QueryExecutorProvider, schema: string, activityId: string, duration: number) {
    const rules = sql.id(schema, "activity_rules");
    await sql`
      insert into ${rules} (activity_id, version, duration, min_participants, max_participants, provided_equipment,
        required_equipment, is_guided, requires_training, requires_admin_approval, requires_instructor_endorsement,
        instructor_id, detail, min_booking_notice_minutes, max_booking_notice_minutes, cancellation_notice_minutes,
        reschedule_notice_minutes, max_uses_per_slot)
      select activity_id, version + 1, ${duration}, min_participants, max_participants, provided_equipment,
        required_equipment, is_guided, requires_training, requires_admin_approval, requires_instructor_endorsement,
        instructor_id, detail, min_booking_notice_minutes, max_booking_notice_minutes, cancellation_notice_minutes,
        reschedule_notice_minutes, max_uses_per_slot
      from ${rules} where activity_id = ${activityId} order by version desc limit 1
    `.execute(tx);
  }

  async affected(tx: QueryExecutorProvider, schema: string, activityId: string, before: SavedSchedule, schedule: SavedSchedule, now: Date) {
    const newExceptions = schedule.exceptions.filter((entry) =>
      !before.exceptions.some(({ date, reason }) => date === entry.date && reason === entry.reason)).map(({ date }) => date);
    const { rows } = await sql<{ id: string; revision: number; ownerId: string; status: string; reference: string | null; startsAt: Date }>`
      select reservation.id::text, reservation.revision, reservation.user_id::text as "ownerId", reservation.status,
        reservation.reference, (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} as "startsAt"
      from ${sql.id(schema, "reservations")} reservation
      join ${sql.id(schema, "time_slots")} slot on slot.id = reservation.time_slot_id
      join ${sql.id(schema, "activity_rules")} rule on rule.id = slot.activity_rule_id
      where rule.activity_id = ${activityId}
        and (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} > ${now}
        and (reservation.status = 'confirmed' or (${approvalHoldActive(schema, now)}))
        and not (${matchesSchedule(schedule, schedule.durationMinutes)})
        and (${before.revision}::integer = 0 or slot.date = any(${newExceptions}::date[])
          or (${matchesSchedule(before, before.durationMinutes)}))
      order by slot.date, slot.start_time, reservation.id
      for no key update of reservation
    `.execute(tx);
    return rows;
  }

  async refresh(tx: QueryExecutorProvider, schema: string, activityId: string, schedule: SavedSchedule, now: Date) {
    await sql`
      update ${sql.id(schema, "time_slots")} slot set is_active = false
      from ${sql.id(schema, "activity_rules")} rule
      where rule.id = slot.activity_rule_id and rule.activity_id = ${activityId} and slot.is_active
        and (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} >= ${now}
        and not (${matchesSchedule(schedule, schedule.durationMinutes)})
    `.execute(tx);
    await this.materialize(tx, schema, now, now, new Date(now.getTime() + 7 * 86_400_000), activityId);
  }

  // Callers hold the laboratory lock, shared with booking, activity updates and maintenance.
  async materialize(tx: QueryExecutorProvider, schema: string, now: Date, from: Date, to: Date, activityId?: string, searchNext = false) {
    const slots = sql.id(schema, "time_slots");
    const rules = sql.id(schema, "activity_rules");
    await sql`
      with candidates as (
        select schedule.activity_id, latest.id as rule_id, latest.max_uses_per_slot, day.value::date as date,
          time '00:00' + make_interval(mins => minute.value) as start_time,
          (case when minute.value + latest.duration = 1440 then time '24:00' else time '00:00' + make_interval(mins => minute.value + latest.duration) end) as end_time
        from ${sql.id(schema, "activity_schedules")} schedule
        join ${sql.id(schema, "activities")} activity on activity.id = schedule.activity_id and activity.is_active
        join lateral (
          select id, duration, max_uses_per_slot, min_booking_notice_minutes
          from ${rules} where activity_id = schedule.activity_id order by version desc limit 1
        ) latest on true
        cross join lateral (
          select (greatest(${from}::timestamptz, ${now}::timestamptz) at time zone ${laboratoryTimeZone})::date::timestamp as first_day,
            (${to}::timestamptz at time zone ${laboratoryTimeZone})::date::timestamp as last_day,
            ((${now}::timestamptz + latest.min_booking_notice_minutes * interval '1 minute')
              at time zone ${laboratoryTimeZone})::date::timestamp as notice_day
        ) bounds
        cross join lateral (
          select generate_series(bounds.first_day, bounds.last_day + case when ${searchNext} then interval '8 days' else interval '0' end,
            interval '1 day') as value
          union
          select generate_series(bounds.notice_day, bounds.notice_day + interval '8 days', interval '1 day')
          where ${searchNext} and bounds.notice_day > bounds.last_day
        ) day
        cross join lateral jsonb_to_recordset(schedule.weekly_blocks) block(days jsonb, start integer, "end" integer)
        cross join lateral generate_series(block.start, block."end" - latest.duration, latest.duration) minute(value)
        where (${activityId ?? null}::bigint is null or schedule.activity_id = ${activityId ?? null}::bigint)
          and block.days @> to_jsonb(extract(isodow from day.value)::integer)
          and (day.value + make_interval(mins => minute.value)) at time zone ${laboratoryTimeZone} >= ${now}
          and not exists (
            select 1 from jsonb_to_recordset(schedule.date_exceptions) exception(date date) where exception.date = day.value::date
          )
      )
      insert into ${slots} as existing (activity_rule_id, date, start_time, end_time, slot_limit)
      select rule_id, candidate.date, candidate.start_time, candidate.end_time, coalesce(candidate.max_uses_per_slot, 1)
      from candidates candidate
      where not exists (
        select 1 from ${slots} slot join ${rules} rule on rule.id = slot.activity_rule_id
        where rule.activity_id = candidate.activity_id and slot.date = candidate.date
          and slot.start_time < candidate.end_time and slot.end_time > candidate.start_time
          and (slot.is_active or (
            (slot.start_time, slot.end_time) <> (candidate.start_time, candidate.end_time)
            and exists (
              select 1 from ${sql.id(schema, "reservations")} reservation where reservation.time_slot_id = slot.id
                and (reservation.status in ('confirmed', 'in_progress') or (${approvalHoldActive(schema, now)}))
            )
          ))
      )
      on conflict (date, start_time, activity_rule_id) do update set is_active = true
      where not existing.is_active and existing.end_time = excluded.end_time
    `.execute(tx);
  }
}
