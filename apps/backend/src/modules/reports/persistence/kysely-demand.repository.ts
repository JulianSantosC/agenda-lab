import { Injectable } from "@nestjs/common";
import { sql, type QueryExecutorProvider } from "kysely";

import type { DemandFact, HourFact, UnmetFact } from "../domain/entities/demand-report.entity";
import { DemandRepository, type DemandFilter } from "../domain/repositories/demand.repository";

// Statuses of a reservation that took (or will take) the slot. Cancelled ones and `pending_spot_availability`
// (waiting for a spot, so part of the waitlist) are not counted as demand.
const taken = sql`('confirmed', 'in_progress', 'completed', 'no_show')`;
const pending = sql`('pending_approval', 'pending_training_approval')`;
const notApproved = sql`('rejected', 'expired')`;

@Injectable()
export class KyselyDemandRepository implements DemandRepository {
  async findDemand(executor: QueryExecutorProvider, schema: string, { from, to, activityId }: DemandFilter) {
    // The left joins keep activities with no reservations (count 0). Inactive activities show up only if they have demand.
    // count() comes back from pg as a string, so every count is cast.
    const { rows } = await sql<DemandFact>`
      select activity.id::text as "activityId", activity.name as "activityName", activity.is_active as active,
        (count(reservation.id) filter (where reservation.status in ${taken}))::int as confirmed,
        (count(reservation.id) filter (where reservation.status in ${pending}))::int as "pendingApproval",
        (count(reservation.id) filter (where reservation.status in ${notApproved}))::int as "notApproved"
      from ${sql.table(`${schema}.activities`)} activity
      left join ${sql.table(`${schema}.activity_rules`)} rule on rule.activity_id = activity.id
      left join ${sql.table(`${schema}.time_slots`)} slot on slot.activity_rule_id = rule.id
        and slot.date between ${from}::date and ${to}::date
      left join ${sql.table(`${schema}.reservations`)} reservation on reservation.time_slot_id = slot.id
      where (${activityId}::bigint is null or activity.id = ${activityId}::bigint)
      group by activity.id, activity.name, activity.is_active
      having activity.is_active or count(reservation.id) filter (where reservation.status in ${taken} or reservation.status in ${pending} or reservation.status in ${notApproved}) > 0
      order by activity.name, activity.id
    `.execute(executor);
    return rows;
  }

  async findHours(executor: QueryExecutorProvider, schema: string, { from, to, activityId }: DemandFilter) {
    // Slot date and time are stored without time zone, so the hour is the one the user sees.
    const { rows } = await sql<HourFact>`
      select to_char(slot.date, 'YYYY-MM-DD') as date, extract(hour from slot.start_time)::int as hour, count(*)::int as reservations
      from ${sql.table(`${schema}.reservations`)} reservation
      join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
      join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
      where reservation.status in ${taken}
        and slot.date between ${from}::date and ${to}::date
        and (${activityId}::bigint is null or rule.activity_id = ${activityId}::bigint)
      group by slot.date, extract(hour from slot.start_time)
      order by slot.date, extract(hour from slot.start_time)
    `.execute(executor);
    return rows;
  }

  async findUnmet(executor: QueryExecutorProvider, schema: string, { from, to, activityId }: DemandFilter) {
    // The cause is the current type of the request: `availability` (no capacity) or `incomplete_minimum` (minimum not reached).
    // A request that was accepted or cancelled is not unmet demand. The slot comes from the request itself or, for
    // requests tied to a reservation, from that reservation.
    const { rows } = await sql<UnmetFact>`
      select activity.id::text as "activityId", activity.name as "activityName",
        (count(*) filter (where entry.type = 'availability'))::int as "noCapacity",
        (count(*) filter (where entry.type = 'incomplete_minimum'))::int as "minimumNotReached"
      from ${sql.table(`${schema}.waitlist_entries`)} entry
      left join ${sql.table(`${schema}.reservations`)} linked on linked.id = entry.reservation_id
      join ${sql.table(`${schema}.time_slots`)} slot on slot.id = coalesce(entry.time_slot_id, linked.time_slot_id)
      join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
      join ${sql.table(`${schema}.activities`)} activity on activity.id = rule.activity_id
      where entry.status in ('waiting', 'notified', 'rejected', 'expired')
        and entry.type in ('availability', 'incomplete_minimum')
        and slot.date between ${from}::date and ${to}::date
        and (${activityId}::bigint is null or rule.activity_id = ${activityId}::bigint)
      group by activity.id, activity.name
      order by activity.name, activity.id
    `.execute(executor);
    return rows;
  }
}