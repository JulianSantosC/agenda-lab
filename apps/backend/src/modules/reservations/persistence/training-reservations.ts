import { sql } from "kysely";
import type { ReservationTransaction } from "./reservation.repository";
import { approvalHoldActive, laboratoryTimeZone } from "../../scheduling/persistence/booking-times";

export async function findTrainingActivity(tx: ReservationTransaction, schema: string, activityId: string) {
  const { rows: [training] } = await sql<{ id: string; name: string }>`
    select id::text, name from ${sql.table(`${schema}.activities`)}
    where training_for_activity_id = ${activityId} and is_active`.execute(tx);
  return training;
}

export async function isTrainingForActivePractice(tx: ReservationTransaction, schema: string, trainingId: string) {
  const activities = sql.table(`${schema}.activities`);
  const { rows } = await sql`
    select 1 from ${activities} training
    join ${activities} practice on practice.id = training.training_for_activity_id
    where training.id = ${trainingId} and practice.is_active`.execute(tx);
  return rows.length > 0;
}

export async function findEligibleTraining(tx: ReservationTransaction, schema: string, trainingId: string,
  userId: string, practiceStart: Date, now: Date) {
  const { rows: [training] } = await sql<{ id: string; pending: boolean }>`
    select reservation.id::text, reservation.status = 'pending_approval' as pending
    from ${sql.table(`${schema}.reservations`)} reservation
    join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
    join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
    where reservation.user_id = ${userId} and reservation.type = 'training' and rule.activity_id = ${trainingId}
      and ((slot.date + slot.end_time) at time zone ${laboratoryTimeZone}) < ${practiceStart}
      and ((reservation.status in ('confirmed', 'in_progress') and
            ((slot.date + slot.end_time) at time zone ${laboratoryTimeZone}) > ${now})
        or (reservation.status = 'completed' and reservation.actual_attendees > 0)
        or (reservation.status = 'pending_approval' and (${approvalHoldActive(schema, now)})))
    order by pending, reservation.id desc limit 1`.execute(tx);
  return training;
}

export async function hasLinkedTraining(tx: ReservationTransaction, schema: string, id: string) {
  const { rows: [row] } = await sql<{ linked: boolean }>`
    select exists (
      select 1 from ${sql.table(`${schema}.reservations`)}
      where id = ${id} and (type = 'training' or training_reservation_id is not null)
    ) as linked`.execute(tx);
  return row.linked;
}
