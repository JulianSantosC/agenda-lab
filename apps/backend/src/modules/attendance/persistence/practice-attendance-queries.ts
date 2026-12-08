import { sql } from "kysely";

export const isPracticeReservation = sql`reservation.type in ('normal', 'teaching_practice') and activity.type = 'normal'`;

export const practiceDecisionProjection = sql`case when decision.reservation_id is not null then
  json_build_object('result', decision.result, 'reason', decision.reason, 'decidedAt', decision.decided_at)
end`;

export function practiceAttendanceProjection(schema: string) {
  return sql`left join lateral (
    select min_participants, max_participants from ${sql.table(`${schema}.activity_rules`)}
    where activity_id = activity.id order by version desc limit 1
  ) attendance_rule on true`;
}

export const attendanceCapacity = sql`least(attendance_rule.max_participants, reservation.registered_attendees)`;
