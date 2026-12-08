import { sql } from "kysely";
import { laboratoryTimeZone } from "../../scheduling/persistence/availability.repository";

export function waitlistFrom(schema: string) {
  return sql`${sql.table(`${schema}.waitlist_entries`)} entry
    left join ${sql.table(`${schema}.reservations`)} linked on linked.id = entry.reservation_id and linked.user_id = entry.student_id
    join ${sql.table(`${schema}.time_slots`)} slot on slot.id = coalesce(entry.time_slot_id, linked.time_slot_id)`;
}

export function slotStartsAt() {
  return sql`(slot.date + slot.start_time) at time zone ${laboratoryTimeZone}`;
}

export const waitingForSlot = sql`(
  (entry.reservation_id is null and entry.status in ('waiting', 'notified'))
  or (linked.status = 'pending_spot_availability' and entry.status in ('waiting', 'notified', 'accepted'))
)`;
