import { Injectable } from "@nestjs/common";
import { sql } from "kysely";
import { randomUUID } from "node:crypto";
import type { ReservationTransaction } from "../../reservations/persistence/reservation.repository";
import { laboratoryTimeZone } from "../../scheduling/persistence/booking-times";

export interface TrainingConfiguration {
  maxAttendees: number;
  slot?: { date: string; startTime: string; endTime: string };
}

@Injectable()
export class ActivityTrainingRepository {
  async list(tx: ReservationTransaction, schema: string) {
    const activities = sql.table(`${schema}.activities`);
    const rules = sql.table(`${schema}.activity_rules`);
    const { rows } = await sql<{ id: string; name: string; maxAttendees: number | null }>`
      select practice.id::text, practice.name, current_training.max_participants as "maxAttendees"
      from ${activities} practice
      join lateral (select requires_training from ${rules} where activity_id = practice.id order by version desc limit 1) r on true
      left join ${activities} training on training.training_for_activity_id = practice.id
      left join lateral (select max_participants from ${rules} where activity_id = training.id order by version desc limit 1) current_training on true
      where practice.type = 'normal' and r.requires_training and practice.is_active
      order by practice.name, practice.id`.execute(tx);
    return rows;
  }

  async upcoming(tx: ReservationTransaction, schema: string, activityId: string, now: Date) {
    const { rows } = await sql<{ id: string; startsAt: Date; endsAt: Date }>`
      select slot.id::text, (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} as "startsAt",
        (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as "endsAt"
      from ${sql.table(`${schema}.time_slots`)} slot
      join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
      join ${sql.table(`${schema}.activities`)} training on training.id = rule.activity_id
      where training.training_for_activity_id = ${activityId} and slot.is_active
        and (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} > ${now}
      order by slot.date, slot.start_time`.execute(tx);
    return rows;
  }

  async overlaps(tx: ReservationTransaction, schema: string, activityId: string, slot: NonNullable<TrainingConfiguration["slot"]>) {
    const { rows } = await sql`
      select 1 from ${sql.table(`${schema}.time_slots`)} scheduled
      join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = scheduled.activity_rule_id
      join ${sql.table(`${schema}.activities`)} training on training.id = rule.activity_id
      where training.training_for_activity_id = ${activityId} and scheduled.is_active
        and scheduled.date = ${slot.date} and scheduled.start_time < ${slot.endTime}
        and scheduled.end_time > ${slot.startTime} limit 1`.execute(tx);
    return rows.length > 0;
  }

  async save(tx: ReservationTransaction, schema: string, actor: string, activity: { id: string; name: string; maxAttendees: number | null },
    { maxAttendees, slot }: TrainingConfiguration) {
    const activities = sql.table(`${schema}.activities`);
    const rules = sql.table(`${schema}.activity_rules`);
    const { rows: [training] } = await sql<{ id: string }>`
      insert into ${activities} (code, name, type, training_for_activity_id)
      values (${randomUUID()}, ${`Capacitación · ${activity.name}`}, 'training', ${activity.id})
      on conflict (training_for_activity_id) do update set name = excluded.name
      returning id::text`.execute(tx);
    if (activity.maxAttendees !== maxAttendees) {
      await sql`
        insert into ${rules} (activity_id, version, duration, min_participants, max_participants, requires_admin_approval)
        select ${training.id}, coalesce(max(version), 0) + 1, 60, 1, ${maxAttendees}, true
        from ${rules} where activity_id = ${training.id}`.execute(tx);
    }
    let slotId: string | null = null;
    if (slot) {
      const { rows: [created] } = await sql<{ id: string }>`
        insert into ${sql.table(`${schema}.time_slots`)} (activity_rule_id, date, start_time, end_time, slot_limit)
        select id, ${slot.date}, ${slot.startTime}, ${slot.endTime}, 32767
        from ${rules} where activity_id = ${training.id} order by version desc limit 1
        returning id::text`.execute(tx);
      slotId = created.id;
    }
    await sql`
      insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result, detail)
      values (${actor}, 'activity.training_configured', 'activity', ${activity.id}, 'success',
        jsonb_build_object('previousCapacity', ${activity.maxAttendees}::integer, 'capacity', ${maxAttendees}::integer,
          'newSlotId', ${slotId}::text))`.execute(tx);
  }
}
