import { Injectable } from "@nestjs/common";
import { sql } from "kysely";
import { randomUUID } from "node:crypto";
import { INSTRUCTOR_ROLE_NAME } from "../../identity/domain/services/user-identity.service";
import type { ReservationTransaction } from "../../reservations/persistence/reservation.repository";
import { approvalHoldActive, laboratoryTimeZone } from "../../scheduling/persistence/booking-times";
import type { ActivityRestrictions, ActivitySettings, ManagedActivity } from "../domain/entities/managed-activity";

const auditedRules = [
  "minBookingNoticeMinutes", "maxBookingNoticeMinutes", "cancellationNoticeMinutes", "rescheduleNoticeMinutes",
  "maxUsesPerSlot", "requiresAdminApproval", "requiresInstructorEndorsement", "type", "trainingForActivityId",
] as const;

@Injectable()
export class ManagedActivitiesRepository {
  async list(tx: ReservationTransaction, schema: string, id?: string) {
    const { rows } = await sql<ManagedActivity>`
      select a.id::text, r.version as revision, 'CA-' || r.id as "ruleVersion", a.name, a.description,
        a.additional_note as "additionalNote", a.is_active as active, a.cancelled_at as "cancelledAt", a.type,
        a.training_for_activity_id::text as "trainingForActivityId", r.duration as "durationMinutes",
        r.min_participants as "minAttendees", r.max_participants as "maxAttendees",
        r.provided_equipment as "providedEquipment", r.required_equipment as "requiredEquipment",
        r.is_guided as guided, r.requires_training as "requiresTraining",
        r.min_booking_notice_minutes as "minBookingNoticeMinutes",
        r.max_booking_notice_minutes as "maxBookingNoticeMinutes",
        r.cancellation_notice_minutes as "cancellationNoticeMinutes",
        r.reschedule_notice_minutes as "rescheduleNoticeMinutes",
        r.max_uses_per_slot as "maxUsesPerSlot",
        r.requires_admin_approval as "requiresAdminApproval",
        r.requires_instructor_endorsement as "requiresInstructorEndorsement", r.instructor_id::text as "instructorId"
      from ${sql.table(`${schema}.activities`)} a
      join lateral (
        select * from ${sql.table(`${schema}.activity_rules`)}
        where activity_id = a.id order by version desc limit 1
      ) r on true
      where (${id ?? null}::bigint is null or a.id = ${id ?? null}::bigint)
      order by a.name, a.id
    `.execute(tx);
    return rows;
  }

  async instructors(tx: ReservationTransaction, id?: string) {
    const { rows } = await sql<{ id: string; name: string }>`
      select u.id::text, u.full_name as name from public.users u join public.roles r on r.id = u.role_id
      where u.is_active and r.name = ${INSTRUCTOR_ROLE_NAME}
        and (${id ?? null}::bigint is null or u.id = ${id ?? null}::bigint)
      order by u.full_name, u.id
    `.execute(tx);
    return rows;
  }

  async notifyTrainingPublished(tx: ReservationTransaction, schema: string, activityId: string, name: string) {
    await sql`
      with subscribers as (
        delete from ${sql.table(`${schema}.training_publication_subscriptions`)}
        where activity_id = ${activityId}
        returning user_id
      )
      insert into ${sql.table(`${schema}.notifications`)} (user_id, message)
      select user_id, ${`Ya puede consultar «${name}» en el catálogo. La solicitud de capacitación requiere aprobación del administrador del laboratorio.`}
      from subscribers
    `.execute(tx);
  }

  async hasTraining(tx: ReservationTransaction, schema: string, activityId: string) {
    const { rows } = await sql`
      select 1 from ${sql.table(`${schema}.activities`)} where training_for_activity_id = ${activityId} and cancelled_at is null
    `.execute(tx);
    return rows.length > 0;
  }

  async hasName(tx: ReservationTransaction, schema: string, name: string, id?: string) {
    const { rows } = await sql`
      select 1 from ${sql.table(`${schema}.activities`)}
      where cancelled_at is null and lower(btrim(name)) = lower(${name}) and id is distinct from ${id ?? null}::bigint limit 1
    `.execute(tx);
    return rows.length > 0;
  }

  async affected(tx: ReservationTransaction, schema: string, before: ManagedActivity, next: ActivitySettings, now: Date) {
    const all = (before.active && !next.active) || before.durationMinutes !== next.durationMinutes
      || before.requiresTraining !== next.requiresTraining || before.requiresAdminApproval !== next.requiresAdminApproval
      || before.requiresInstructorEndorsement !== next.requiresInstructorEndorsement || before.instructorId !== next.instructorId;
    if (!all && before.minAttendees >= next.minAttendees && before.maxAttendees <= next.maxAttendees) return [];
    const { rows } = await sql<{ id: string; reference: string | null; startsAt: Date; attendees: number | null }>`
      with bookings as (
        select reservation.id, reservation.reference, (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} as "startsAt",
          reservation.registered_attendees as attendees,
          sum(reservation.registered_attendees) over (partition by slot.date, slot.start_time, slot.end_time) as total,
          bool_or(reservation.registered_attendees is null) over (partition by slot.date, slot.start_time, slot.end_time) as incomplete
        from ${sql.table(`${schema}.reservations`)} reservation
        join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
        join ${sql.table(`${schema}.activity_rules`)} r on r.id = slot.activity_rule_id
        where r.activity_id = ${before.id} and (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} > ${now}
          and (reservation.status = 'confirmed' or (${approvalHoldActive(schema, now)}))
      )
      select id::text, reference, "startsAt", attendees from bookings
      where ${all}
        or (${next.maxAttendees < before.maxAttendees} and (incomplete or total > ${next.maxAttendees}))
        or (${next.minAttendees > before.minAttendees} and (attendees is null or attendees < ${next.minAttendees}))
      order by "startsAt", id::bigint
    `.execute(tx);
    return rows;
  }

  async cancellationScope(tx: ReservationTransaction, schema: string, activityId: string, now: Date, lock: boolean) {
    const startsAt = sql`(slot.date + slot.start_time) at time zone ${laboratoryTimeZone}`;
    return (await sql<{ id: string; ownerId: string; revision: number; reference: string | null; startsAt: Date;
      attendees: number | null; status: string; activityName: string }>`
      with own_bookings as (
        select reservation.id from ${sql.table(`${schema}.reservations`)} reservation
        join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
        join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
        where rule.activity_id = ${activityId} and ${startsAt} > ${now}
          and (reservation.status = 'confirmed' or (${approvalHoldActive(schema, now)}))
      )
      select reservation.id::text, reservation.user_id::text as "ownerId", reservation.revision, reservation.reference,
        ${startsAt} as "startsAt", reservation.registered_attendees as attendees, reservation.status, activity.name as "activityName"
      from ${sql.table(`${schema}.reservations`)} reservation
      join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
      join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
      join ${sql.table(`${schema}.activities`)} activity on activity.id = rule.activity_id
      where ${startsAt} > ${now} and (reservation.status = 'confirmed' or (${approvalHoldActive(schema, now)}))
        and (reservation.id in (select id from own_bookings) or reservation.training_reservation_id in (select id from own_bookings))
      order by "startsAt", reservation.id ${lock ? sql`for no key update of reservation` : sql``}`.execute(tx)).rows;
  }

  async cancel(tx: ReservationTransaction, schema: string, activityId: string, actorId: string, reason: string, now: Date, affected: string[]) {
    await sql`update ${sql.table(`${schema}.activities`)} set is_active = false, cancelled_at = ${now} where id = ${activityId}`.execute(tx);
    await sql`insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result, detail, created_at)
      values (${actorId}, 'activity.cancelled', 'activity', ${activityId}, 'success',
        ${JSON.stringify({ reason, affected })}::jsonb, ${now})`.execute(tx);
  }

  async save(tx: ReservationTransaction, schema: string, actor: string, data: ActivitySettings & ActivityRestrictions, before?: ManagedActivity) {
    const activities = sql.table(`${schema}.activities`);
    const rules = sql.table(`${schema}.activity_rules`);
    const { rows: [{ id }] } = await (before ? sql<{ id: string }>`
      update ${activities} set name = ${data.name}, description = ${data.description},
        additional_note = ${data.additionalNote}, is_active = ${data.active}
      where id = ${before.id} returning id::text
    ` : sql<{ id: string }>`
      insert into ${activities} (code, name, description, additional_note, is_active, type, training_for_activity_id)
      values (${randomUUID()}, ${data.name}, ${data.description}, ${data.additionalNote}, ${data.active},
        ${data.type}, ${data.trainingForActivityId}) returning id::text
    `).execute(tx);
    const { rows: [rule] } = await sql<{ id: string }>`
      insert into ${rules} (activity_id, version, duration, min_participants, max_participants,
        provided_equipment, required_equipment, is_guided, requires_training, requires_admin_approval,
        requires_instructor_endorsement, instructor_id, detail,
        min_booking_notice_minutes, max_booking_notice_minutes, cancellation_notice_minutes, reschedule_notice_minutes, max_uses_per_slot)
      select ${id}, coalesce(r.version, 0) + 1, ${data.durationMinutes}, ${data.minAttendees}, ${data.maxAttendees},
        ${data.providedEquipment}, ${data.requiredEquipment}, ${data.guided}, ${data.requiresTraining},
        ${data.requiresAdminApproval}, ${data.requiresInstructorEndorsement}, ${data.instructorId}, r.detail,
        ${data.minBookingNoticeMinutes}, ${data.maxBookingNoticeMinutes},
        ${data.cancellationNoticeMinutes}, ${data.rescheduleNoticeMinutes}, ${data.maxUsesPerSlot}
      from (select 1) seed left join lateral (
        select * from ${rules} where activity_id = ${id} order by version desc limit 1
      ) r on true
      returning id::text
    `.execute(tx);
    const changedFields = (Object.keys(data) as (keyof (ActivitySettings & ActivityRestrictions))[])
      .filter((field) => !before || before[field] !== data[field]);
    const changes = Object.fromEntries(auditedRules.filter((field) => changedFields.includes(field)).map((field) => [
      field, { previous: before?.[field] ?? null, current: data[field] },
    ]));
    await sql`
      insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result, detail)
      values (${actor}, ${before ? "activity.updated" : "activity.created"}, 'activity', ${id}, 'success',
        jsonb_build_object('changedFields', ${JSON.stringify(changedFields)}::jsonb, 'active', ${data.active}::boolean, 'previousRevision', ${before?.revision ?? null}::integer,
          'ruleVersion', ${`CA-${rule.id}`}::text, 'changes', ${JSON.stringify(changes)}::jsonb))
    `.execute(tx);
    return (await this.list(tx, schema, id))[0];
  }
}
