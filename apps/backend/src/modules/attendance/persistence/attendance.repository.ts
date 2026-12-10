import { Injectable } from "@nestjs/common";
import { sql } from "kysely";
import type { ReservationTransaction } from "../../reservations/persistence/reservation.repository";
import { laboratoryTimeZone } from "../../scheduling/persistence/availability.repository";
import type { AttendanceCapture, AttendanceChange, AttendanceCorrection, PracticeAttendance, PracticeDecision, PracticeDecisionInput } from "../domain/practice-attendance";
import { attendanceCapacity, groupAttendance, isPracticeReservation, practiceAttendanceProjection,
  practiceDecisionJoin, practiceDecisionProjection } from "./practice-attendance-queries";

interface AttendanceReservation extends PracticeAttendance {
  revision: number;
  status: string;
  startsAt: Date;
  endsAt: Date;
  isPractice: boolean;
  practiceDecision: PracticeDecision | null;
  decidedBy: string | null;
  decisionActualAttendees: number | null;
  decisionMinimumAttendees: number | null;
  waitlistGroupId: string | null;
}

@Injectable()
export class AttendanceRepository {
  async hasEntry(transaction: ReservationTransaction, schema: string, id: string, revision: number) {
    const { rows } = await sql`select 1 from ${sql.table(`${schema}.audit_logs`)}
      where entity = 'reservation' and entity_id = ${id} and action = 'attendance.entry_validated'
        and result = 'success' and (detail ->> 'revision')::int = ${revision} limit 1`.execute(transaction);
    return rows.length > 0;
  }

  async recordEntryAttempt(transaction: ReservationTransaction, schema: string, id: string | null, actor: string,
    now: Date, result: string, credential?: { laboratoryId: string; reservationId: string; revision: number }) {
    await sql`insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result, detail, created_at)
      values (${actor}, 'attendance.entry_validated', 'reservation', ${id}, ${result === "valid" ? "success" : "failure"},
        ${JSON.stringify({ result, ...credential })}::jsonb, ${now})`.execute(transaction);
  }
  async owner(transaction: ReservationTransaction, schema: string, id: string) {
    const { rows: [reservation] } = await sql<{ userId: string }>`
      select user_id::text as "userId" from ${sql.table(`${schema}.reservations`)} where id = ${id}
    `.execute(transaction);
    return reservation?.userId;
  }

  async noShow(transaction: ReservationTransaction, schema: string, id: string) {
    const { rows: [confirmation] } = await sql<{ revision: number; actualAttendees: number | null; confirmedBy: string; confirmedAt: Date }>`
      select revision, actual_attendees as "actualAttendees", confirmed_by::text as "confirmedBy", confirmed_at as "confirmedAt"
      from ${sql.table(`${schema}.no_show_confirmations`)} where reservation_id = ${id}
    `.execute(transaction);
    return confirmation;
  }

  async recordNoShow(transaction: ReservationTransaction, schema: string, id: string, ownerId: string, actor: string,
    input: AttendanceChange, now: Date) {
    await sql`
      with infraction as (
        insert into ${sql.table(`${schema}.infractions`)} (user_id, reservation_id, type, created_at)
        values (${ownerId}, ${id}, 'no_show', ${now}) returning id
      )
      insert into ${sql.table(`${schema}.no_show_confirmations`)}
        (reservation_id, infraction_id, revision, actual_attendees, confirmed_by, confirmed_at)
      select ${id}::bigint, id, ${input.expectedRevision}::int, ${input.expectedActualAttendees}::smallint, ${actor}::bigint, ${now}::timestamptz
      from infraction
    `.execute(transaction);
    await sql`update ${sql.table(`${schema}.reservations`)} set status = 'no_show', qr_code_hash = null where id = ${id}`
      .execute(transaction);
    await this.audit(transaction, schema, id, actor, "attendance.no_show_confirmed", now, {
      revision: input.expectedRevision, actualAttendees: input.expectedActualAttendees,
    });
  }

  async lockReservation(transaction: ReservationTransaction, schema: string, id: string) {
    const reservations = sql.table(`${schema}.reservations`);
    // Read the decision in a new statement after obtaining the lock, including any concurrent insert.
    const { rows: [locked] } = await sql`select id from ${reservations} where id = ${id} for update`.execute(transaction);
    if (!locked) return undefined;

    const { rows: [reservation] } = await sql<AttendanceReservation>`
      select reservation.revision, reservation.status, reservation.actual_attendees as "actualAttendees",
        reservation.attendance_places as "attendancePlaces",
        (${isPracticeReservation}) as "isPractice", attendance_rule.min_participants as "minimumAttendees",
        ${attendanceCapacity} as "maximumAttendees",
        reservation.waitlist_group_id::text as "waitlistGroupId", ${groupAttendance(schema)} as "groupAttendees",
        (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} as "startsAt",
        (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as "endsAt",
        ${practiceDecisionProjection} as "practiceDecision", decision.decided_by::text as "decidedBy",
        decision.actual_attendees as "decisionActualAttendees",
        decision.minimum_attendees as "decisionMinimumAttendees"
      from ${reservations} reservation
      join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
      join ${sql.table(`${schema}.activity_rules`)} slot_rule on slot_rule.id = slot.activity_rule_id
      join ${sql.table(`${schema}.activities`)} activity on activity.id = slot_rule.activity_id
      ${practiceAttendanceProjection(schema)}
      ${practiceDecisionJoin(schema)}
      where reservation.id = ${id}
    `.execute(transaction);
    if (reservation && !reservation.waitlistGroupId) delete reservation.groupAttendees;
    return reservation;
  }

  async previousCapture(transaction: ReservationTransaction, schema: string, id: string, actor: string, input: AttendanceCapture) {
    const { rows: [capture] } = await sql<{ actualAttendees: number; minimumAttendees: number }>`
      select (detail ->> 'actualAttendees')::int as "actualAttendees", (detail ->> 'minimumAttendees')::int as "minimumAttendees"
      from ${sql.table(`${schema}.audit_logs`)}
      where user_id = ${actor} and entity = 'reservation' and entity_id = ${id} and action = 'attendance.recorded'
        and (detail ->> 'revision')::int = ${input.expectedRevision}
        and (detail ->> 'previousActualAttendees')::int is not distinct from ${input.expectedActualAttendees}::int
        and (detail ->> 'actualAttendees')::int = ${input.actualAttendees}
        and detail -> 'attendancePlaces' is not distinct from ${input.attendancePlaces === undefined ? null : JSON.stringify(input.attendancePlaces)}::jsonb
      limit 1
    `.execute(transaction);
    return capture;
  }

  async recordAttendance(transaction: ReservationTransaction, schema: string, id: string, actor: string,
    input: AttendanceCapture, minimumAttendees: number, now: Date) {
    await sql`update ${sql.table(`${schema}.reservations`)} set actual_attendees = ${input.actualAttendees},
      attendance_places = ${input.attendancePlaces ?? null}::smallint[], updated_at = ${now}
      where id = ${id}`.execute(transaction);
    await this.audit(transaction, schema, id, actor, "attendance.recorded", now, {
      revision: input.expectedRevision, previousActualAttendees: input.expectedActualAttendees,
      actualAttendees: input.actualAttendees, minimumAttendees, attendancePlaces: input.attendancePlaces,
    });
  }

  async recordCorrection(transaction: ReservationTransaction, schema: string, id: string, actor: string,
    input: AttendanceCorrection, now: Date, status: string) {
    const restore = status === "no_show" && input.actualAttendees > 0;
    await sql`update ${sql.table(`${schema}.reservations`)} set actual_attendees = ${input.actualAttendees},
      attendance_places = ${input.attendancePlaces ?? null}::smallint[],
      status = case when ${restore} then 'completed' else status end, updated_at = ${now} where id = ${id}`.execute(transaction);
    await this.audit(transaction, schema, id, actor, "attendance.corrected", now, {
      revision: input.expectedRevision, previousStatus: status, previousActualAttendees: input.expectedActualAttendees,
      previousAttendancePlaces: input.expectedAttendancePlaces, actualAttendees: input.actualAttendees,
      attendancePlaces: input.attendancePlaces ?? null, reason: input.reason,
    });
    if (restore) {
      const { rows: [infraction] } = await sql<{ id: string }>`
        update ${sql.table(`${schema}.infractions`)} set voided_at = ${now}
        where id = (select infraction_id from ${sql.table(`${schema}.no_show_confirmations`)} where reservation_id = ${id})
        returning id::text`.execute(transaction);
      return infraction?.id;
    }
  }

  async hasCorrection(transaction: ReservationTransaction, schema: string, id: string, actor: string, input: AttendanceCorrection) {
    const { rows } = await sql`select 1 from ${sql.table(`${schema}.audit_logs`)}
      where entity = 'reservation' and entity_id = ${id} and action = 'attendance.corrected' and user_id = ${actor}
        and detail @> ${JSON.stringify({ revision: input.expectedRevision, previousActualAttendees: input.expectedActualAttendees,
          previousAttendancePlaces: input.expectedAttendancePlaces, actualAttendees: input.actualAttendees,
          attendancePlaces: input.attendancePlaces ?? null, reason: input.reason })}::jsonb limit 1`.execute(transaction);
    return rows.length > 0;
  }

  async recordDecision(transaction: ReservationTransaction, schema: string, id: string, actor: string,
    input: PracticeDecisionInput, actualAttendees: number, minimumAttendees: number, now: Date,
    groupId: string | null): Promise<PracticeDecision> {
    const { rows: [saved] } = await sql<{ practiceDecision: PracticeDecision }>`
      insert into ${sql.table(`${schema}.practice_decisions`)} as decision
        (reservation_id, result, reason, decided_by, decided_at, actual_attendees, minimum_attendees, waitlist_group_id)
      values (${id}, ${input.result}, ${input.reason}, ${actor}, ${now}, ${actualAttendees}, ${minimumAttendees}, ${groupId})
      returning ${practiceDecisionProjection} as "practiceDecision"
    `.execute(transaction);
    await this.audit(transaction, schema, id, actor, "attendance.practice_decided", now, {
      revision: input.expectedRevision, result: input.result, actualAttendees, minimumAttendees, ...(groupId && { groupId }),
    });
    return saved.practiceDecision;
  }

  private async audit(transaction: ReservationTransaction, schema: string, id: string, actor: string,
    action: string, now: Date, detail: object) {
    await sql`
      insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result, detail, created_at)
      values (${actor}, ${action}, 'reservation', ${id}, 'success', ${JSON.stringify(detail)}::jsonb, ${now})
    `.execute(transaction);
  }
}
