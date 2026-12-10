import { Injectable } from "@nestjs/common";
import { sql, type QueryExecutorProvider } from "kysely";

import type {
  FollowUpUser, FollowUpUserFilter, LateEvent, LateEventFilter, Page,
} from "../domain/entities/compliance-report.entity";
import { ComplianceRepository } from "../domain/repositories/compliance.repository";
import { laboratoryTimeZone } from "../../scheduling/persistence/booking-times";

@Injectable()
export class KyselyComplianceRepository implements ComplianceRepository {
  async findLateEvents(executor: QueryExecutorProvider, schema: string, filter: LateEventFilter, { limit, offset }: Page) {
    const { from, to, type, user, ruleVersion } = filter;
    // Rows and total share the same conditions. The rule version is the one the reservation was booked under,
    // or the version of its slot's rule when the reservation does not record it.
    const conditions = sql`
      infraction.type in ('late_cancellation', 'late_reschedule')
        and infraction.created_at >= (${from}::date)::timestamp at time zone ${laboratoryTimeZone}
        and infraction.created_at < (${to}::date + 1)::timestamp at time zone ${laboratoryTimeZone}
        and (${type}::text is null or infraction.type = ${type})
        and (${user}::text is null or strpos(lower(person.full_name), lower(${user})) > 0
          or strpos(lower(person.email), lower(${user})) > 0)
        and (${ruleVersion}::int is null or coalesce(booking_rule.version, slot_rule.version) = ${ruleVersion}::int)`;
    const joins = sql`
      from ${sql.table(`${schema}.infractions`)} infraction
      join ${sql.table(`${schema}.reservations`)} reservation on reservation.id = infraction.reservation_id
      join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
      join ${sql.table(`${schema}.activity_rules`)} slot_rule on slot_rule.id = slot.activity_rule_id
      join ${sql.table(`${schema}.activities`)} activity on activity.id = slot_rule.activity_id
      left join ${sql.table(`${schema}.activity_rules`)} booking_rule on booking_rule.id = reservation.booking_rule_id
      join public.users person on person.id = infraction.user_id`;

    const { rows: items } = await sql<LateEvent>`
      select infraction.id::text as id, infraction.type, infraction.created_at as "occurredAt",
        reservation.id::text as "reservationId", reservation.reference as "reservationReference",
        activity.name as "activityName", person.id::text as "userId", person.full_name as "userName",
        person.email as "userEmail", coalesce(booking_rule.version, slot_rule.version)::int as "ruleVersion"
      ${joins}
      where ${conditions}
      order by infraction.created_at desc, infraction.id desc
      limit ${limit} offset ${offset}
    `.execute(executor);
    const { rows: [{ total }] } = await sql<{ total: number }>`
      select count(*)::int as total ${joins} where ${conditions}
    `.execute(executor);
    return { items, total };
  }

  async findFollowUpUsers(executor: QueryExecutorProvider, schema: string, filter: FollowUpUserFilter, { limit, offset }: Page) {
    const { status, user } = filter;
    const conditions = sql`
      note.voided_at is null and (${status}::text is null or (note.remaining_requests > 0) = (${status} = 'active'))
        and (${user}::text is null or strpos(lower(person.full_name), lower(${user})) > 0
          or strpos(lower(person.email), lower(${user})) > 0)`;

    const { rows: items } = await sql<FollowUpUser>`
      select note.id::text as "noteId", person.id::text as "userId", person.full_name as "userName", person.email as "userEmail",
        note.created_at as "createdAt", note.remaining_requests as "remainingReviews",
        case when note.remaining_requests > 0 then 'active' else 'exhausted' end as status,
        json_build_object(
          'lateCancellation', count(infraction.id) filter (where infraction.type = 'late_cancellation'),
          'lateReschedule', count(infraction.id) filter (where infraction.type = 'late_reschedule'),
          'noShow', count(infraction.id) filter (where infraction.type = 'no_show')
        ) as origins
      from ${sql.table(`${schema}.follow_up_notes`)} note
      join public.users person on person.id = note.user_id
      left join ${sql.table(`${schema}.follow_up_note_infractions`)} origin on origin.note_id = note.id
      left join ${sql.table(`${schema}.infractions`)} infraction on infraction.id = origin.infraction_id and infraction.voided_at is null
      where ${conditions}
      group by note.id, person.id
      order by (note.remaining_requests > 0) desc, note.created_at desc, note.id desc
      limit ${limit} offset ${offset}
    `.execute(executor);
    const { rows: [{ total }] } = await sql<{ total: number }>`
      select count(*)::int as total
      from ${sql.table(`${schema}.follow_up_notes`)} note
      join public.users person on person.id = note.user_id
      where ${conditions}
    `.execute(executor);
    return { items, total };
  }

  async auditConsultation(executor: QueryExecutorProvider, schema: string, actorId: string, action: string,
    detail: Record<string, unknown>, now: Date) {
    await sql`
      insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, result, detail, created_at)
      values (${actorId}, ${action}, 'report', 'success', ${JSON.stringify(detail)}::jsonb, ${now})
    `.execute(executor);
  }
}
