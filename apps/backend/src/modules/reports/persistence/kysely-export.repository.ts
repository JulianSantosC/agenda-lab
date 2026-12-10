import { Injectable } from "@nestjs/common";
import { sql, type QueryExecutorProvider } from "kysely";

import type { ExportFilter, ReservationExportRow } from "../domain/entities/export.entity";
import { ExportRepository } from "../domain/repositories/export.repository";

@Injectable()
export class KyselyExportRepository implements ExportRepository {
  async findReservations(executor: QueryExecutorProvider, schema: string, { from, to, activityId, status }: ExportFilter, limit: number) {
    // Slot date and times are stored without time zone, so they are formatted as the user sees them.
    // The rule version is the one the reservation was booked under, or its slot's rule version when it does not record it.
    const { rows } = await sql<ReservationExportRow>`
      select reservation.reference, to_char(slot.date, 'YYYY-MM-DD') as date,
        to_char(slot.start_time, 'HH24:MI') as "startTime", to_char(slot.end_time, 'HH24:MI') as "endTime",
        activity.name as "activityName", coalesce(booking_rule.version, slot_rule.version)::int as "ruleVersion",
        reservation.status, person.full_name as "userName", person.email as "userEmail",
        reservation.registered_attendees::int as "registeredAttendees", reservation.actual_attendees::int as "actualAttendees",
        reservation.created_at as "createdAt"
      from ${sql.table(`${schema}.reservations`)} reservation
      join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
      join ${sql.table(`${schema}.activity_rules`)} slot_rule on slot_rule.id = slot.activity_rule_id
      join ${sql.table(`${schema}.activities`)} activity on activity.id = slot_rule.activity_id
      left join ${sql.table(`${schema}.activity_rules`)} booking_rule on booking_rule.id = reservation.booking_rule_id
      join public.users person on person.id = reservation.user_id
      where slot.date between ${from}::date and ${to}::date
        and (${activityId}::bigint is null or slot_rule.activity_id = ${activityId}::bigint)
        and (${status}::text is null or reservation.status = ${status})
      order by slot.date, slot.start_time, reservation.id
      limit ${limit}
    `.execute(executor);
    return rows;
  }
}