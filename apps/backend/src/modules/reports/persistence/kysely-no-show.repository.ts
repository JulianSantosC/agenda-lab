import { Injectable } from "@nestjs/common";
import { sql, type QueryExecutorProvider } from "kysely";

import type { AttendanceFact } from "../domain/entities/no-show-report.entity";
import { NoShowRepository, type AttendanceFilter } from "../domain/repositories/no-show.repository";
import { laboratoryTimeZone } from "../../scheduling/persistence/booking-times";

@Injectable()
export class KyselyNoShowRepository implements NoShowRepository {
  async findAttendanceFacts(executor: QueryExecutorProvider, schema: string, { from, to, activityId }: AttendanceFilter, now: Date) {
    // Only reservations whose slot already ended are classified; count() comes back from pg as a string, so it is cast.
    //   No asistió      -> the administrator confirmed the no-show (status no_show).
    //   Asistió         -> some attendees were recorded (actual_attendees > 0).
    //   Sin registrar   -> nothing was recorded, or 0 recorded but the no-show was never confirmed.
    // This is the only place that defines those three groups.
    const { rows } = await sql<AttendanceFact>`
      select activity.id::text as "activityId", activity.name as "activityName",
        (count(*) filter (where reservation.status <> 'no_show' and coalesce(reservation.actual_attendees, 0) > 0))::int as attended,
        (count(*) filter (where reservation.status = 'no_show'))::int as "noShow",
        (count(*) filter (where reservation.status <> 'no_show' and coalesce(reservation.actual_attendees, 0) = 0))::int as unregistered
      from ${sql.table(`${schema}.reservations`)} reservation
      join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
      join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
      join ${sql.table(`${schema}.activities`)} activity on activity.id = rule.activity_id
      where reservation.status in ('confirmed', 'in_progress', 'completed', 'no_show')
        and slot.date between ${from}::date and ${to}::date
        and (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} <= ${now}
        and (${activityId}::bigint is null or rule.activity_id = ${activityId}::bigint)
      group by activity.id, activity.name
      order by activity.name, activity.id
    `.execute(executor);
    return rows;
  }
}