import { Injectable } from "@nestjs/common";
import { sql } from "kysely";
import type { ReservationTransaction } from "../../reservations/persistence/reservation.repository";
import { laboratoryTimeZone } from "../../scheduling/persistence/availability.repository";
import type { AttendanceCapture, PracticeAttendance, PracticeDecision, PracticeDecisionInput } from "../domain/practice-attendance";
import { attendanceCapacity, isPracticeReservation, practiceAttendanceProjection, practiceDecisionProjection } from "./practice-attendance-queries";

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
}

@Injectable()
export class AttendanceRepository {
  async lockReservation(transaction: ReservationTransaction, schema: string, id: string) {
    const reservations = sql.table(`${schema}.reservations`);
    // Read the decision in a new statement after obtaining the lock, including any concurrent insert.
    const { rows: [locked] } = await sql`select id from ${reservations} where id = ${id} for update`.execute(transaction);
    if (!locked) return undefined;

    const { rows: [reservation] } = await sql<AttendanceReservation>`
      select reservation.revision, reservation.status, reservation.actual_attendees as "actualAttendees",
        (${isPracticeReservation}) as "isPractice", attendance_rule.min_participants as "minimumAttendees",
        ${attendanceCapacity} as "maximumAttendees",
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
      left join ${sql.table(`${schema}.practice_decisions`)} decision on decision.reservation_id = reservation.id
      where reservation.id = ${id}
    `.execute(transaction);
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
      limit 1
    `.execute(transaction);
    return capture;
  }

  async recordAttendance(transaction: ReservationTransaction, schema: string, id: string, actor: string,
    input: AttendanceCapture, minimumAttendees: number, now: Date) {
    await sql`update ${sql.table(`${schema}.reservations`)} set actual_attendees = ${input.actualAttendees}, updated_at = ${now}
      where id = ${id}`.execute(transaction);
    await this.audit(transaction, schema, id, actor, "attendance.recorded", now, {
      revision: input.expectedRevision, previousActualAttendees: input.expectedActualAttendees,
      actualAttendees: input.actualAttendees, minimumAttendees,
    });
  }

  async recordDecision(transaction: ReservationTransaction, schema: string, id: string, actor: string,
    input: PracticeDecisionInput, actualAttendees: number, minimumAttendees: number, now: Date): Promise<PracticeDecision> {
    const { rows: [saved] } = await sql<{ practiceDecision: PracticeDecision }>`
      insert into ${sql.table(`${schema}.practice_decisions`)} as decision
        (reservation_id, result, reason, decided_by, decided_at, actual_attendees, minimum_attendees)
      values (${id}, ${input.result}, ${input.reason}, ${actor}, ${now}, ${actualAttendees}, ${minimumAttendees})
      returning ${practiceDecisionProjection} as "practiceDecision"
    `.execute(transaction);
    await this.audit(transaction, schema, id, actor, "attendance.practice_decided", now, {
      revision: input.expectedRevision, result: input.result, actualAttendees, minimumAttendees,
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
