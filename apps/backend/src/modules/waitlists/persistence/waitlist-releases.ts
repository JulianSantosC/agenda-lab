import { sql } from "kysely";
import type { ReservationTransaction } from "../../reservations/persistence/reservation.repository";
import { approvalDeadline, laboratoryTimeZone } from "../../scheduling/persistence/availability.repository";
import { slotStartsAt, waitlistFrom, waitingForSlot } from "./waitlist-queries";

export async function queueWaitlistRelease(transaction: ReservationTransaction, schema: string, slotId: string, now: Date) {
  await sql`insert into ${sql.table(`${schema}.waitlist_releases`)} (time_slot_id)
    select slot.id from ${sql.table(`${schema}.time_slots`)} slot
    where slot.id = ${slotId} and (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} > ${now}
    on conflict do nothing`.execute(transaction);
}

export async function hasWaitlistPriority(transaction: ReservationTransaction, schema: string, targetSlotId: string, now: Date) {
  const slots = sql.table(`${schema}.time_slots`);
  const rules = sql.table(`${schema}.activity_rules`);
  const { rows: [result] } = await sql<{ pending: boolean }>`
    with released as (
      select time_slot_id as id from ${sql.table(`${schema}.waitlist_releases`)}
      union
      select slot.id from ${sql.table(`${schema}.reservations`)} reservation
      join ${slots} slot on slot.id = reservation.time_slot_id
      where reservation.status in ('pending_approval', 'pending_training_approval')
        and ${approvalDeadline(schema)} <= ${now}
    )
    select exists (
      select 1 from ${slots} target
      join ${slots} released_slot on released_slot.date = target.date
        and released_slot.start_time < target.end_time and released_slot.end_time > target.start_time
      join released on released.id = released_slot.id
      where target.id = ${targetSlotId}
        and exists (
          select 1 from ${waitlistFrom(schema)}
          join ${rules} requested_rule on requested_rule.id = slot.activity_rule_id
          join ${rules} candidate_rule on candidate_rule.activity_id = requested_rule.activity_id
          join ${slots} candidate on candidate.activity_rule_id = candidate_rule.id
          where ${waitingForSlot} and ${slotStartsAt()} > ${now}
            and (candidate.id = slot.id or entry.accepts_other_slot)
            and candidate.is_active and candidate.date = target.date
            and candidate.start_time < least(released_slot.end_time, target.end_time)
            and candidate.end_time > greatest(released_slot.start_time, target.start_time)
            and (candidate.date + candidate.start_time) at time zone ${laboratoryTimeZone} > ${now}
        )
    ) as pending
  `.execute(transaction);
  return result.pending;
}
