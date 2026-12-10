import { Injectable } from "@nestjs/common";
import { sql, type QueryExecutorProvider } from "kysely";

import type { BlockFact, SlotFact } from "../domain/entities/occupancy-report.entity";
import { OccupancyRepository, type OccupancyFilter } from "../domain/repositories/occupancy.repository";
import { laboratoryTimeZone } from "../../scheduling/persistence/booking-times";

@Injectable()
export class KyselyOccupancyRepository implements OccupancyRepository {
  async findSlotFacts(executor: QueryExecutorProvider, schema: string, { from, to, activityId }: OccupancyFilter) {
    // sum() and count() come back from pg as strings, so every figure is cast to int.
    // Reservations that count: confirmed ones, whatever their stage (the attendance is read from them).
    // A reservation is "unverified" when nobody recorded its attendance; a no-show is already a verified absence.
    const { rows } = await sql<SlotFact>`
      select slot.id::text as "slotId", activity.id::text as "activityId", activity.name as "activityName",
        to_char(slot.date, 'YYYY-MM-DD') as date,
        (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} as "startsAt",
        (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as "endsAt",
        stats.reserved as "reservedAttendees", stats.verified as "verifiedAttendees",
        stats.confirmed as "confirmedReservations", stats.unverified as "unverifiedReservations"
      from ${sql.table(`${schema}.time_slots`)} slot
      join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
      join ${sql.table(`${schema}.activities`)} activity on activity.id = rule.activity_id
      cross join lateral (
        select coalesce(sum(coalesce(reservation.registered_attendees, 0)), 0)::int as reserved,
          coalesce(sum(coalesce(reservation.actual_attendees, 0)), 0)::int as verified,
          count(*)::int as confirmed,
          (count(*) filter (where reservation.actual_attendees is null and reservation.status <> 'no_show'))::int as unverified
        from ${sql.table(`${schema}.reservations`)} reservation
        where reservation.time_slot_id = slot.id
          and reservation.status in ('confirmed', 'in_progress', 'completed', 'no_show')
      ) stats
      where slot.date between ${from}::date and ${to}::date
        and (slot.is_active or stats.confirmed > 0)
        and (${activityId}::bigint is null or rule.activity_id = ${activityId}::bigint)
      order by slot.date, slot.start_time, activity.name, slot.id
    `.execute(executor);
    return rows;
  }

  async findBlocks(executor: QueryExecutorProvider, schema: string, { startsAt, endsAt }: { startsAt: Date; endsAt: Date }) {
    const { rows } = await sql<BlockFact>`
      select block.activity_id::text as "activityId", block.start_date as "startsAt", block.end_date as "endsAt"
      from ${sql.table(`${schema}.blocks`)} block
      where block.status in ('scheduled', 'in_progress')
        and block.start_date < ${endsAt} and block.end_date > ${startsAt}
    `.execute(executor);
    return rows;
  }
}