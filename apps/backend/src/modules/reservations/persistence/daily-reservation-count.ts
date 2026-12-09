import { type RawBuilder, sql } from "kysely";
import { approvalHoldActive } from "../../scheduling/persistence/booking-times";
import { slotStartsAt, waitlistFrom, waitingForSlot } from "../../waitlists/persistence/waitlist-queries";

export function dailyReservationCount(schema: string, userId: string, date: string | RawBuilder<unknown>, now: Date,
  excludeId?: string, excludeWaitlistId?: string) {
  return sql<number>`((
    select count(*) from ${sql.table(`${schema}.reservations`)} reservation
    join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
    where reservation.user_id = ${userId} and slot.date = ${date}
      and reservation.type <> 'teaching_practice'
      and reservation.id is distinct from ${excludeId ?? null}::bigint
      and (reservation.status in ('confirmed', 'in_progress', 'completed', 'no_show') or (${approvalHoldActive(schema, now)}))
  ) + (
    select count(distinct slot.id) from ${waitlistFrom(schema)}
    where entry.student_id = ${userId} and slot.date = ${date} and ${slotStartsAt()} > ${now}
      and ${waitingForSlot}
      and entry.id is distinct from ${excludeWaitlistId ?? null}::bigint
  ))::integer`;
}
