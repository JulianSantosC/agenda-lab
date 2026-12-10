import { Injectable } from "@nestjs/common";
import { laboratoryAdminScope } from "../identity/persistence/laboratory-admin-scope";
import { sql } from "kysely";
import { issueReservationCredential } from "../reservations/persistence/reservation-credentials";
import { queueWaitlistRelease } from "../waitlists/persistence/waitlist-releases";
import type { ReservationTransaction } from "../reservations/persistence/reservation.repository";
import { approvalDeadline, laboratoryTimeZone } from "../scheduling/persistence/availability.repository";

export type ReviewStatus = "on_hold" | "approved" | "rejected" | "completed";
export type ReviewDecision = "approve" | "reject";
// Tells which reviews an actor can see and resolve: the laboratory administrator handles the
// admin approvals of the laboratory, and an instructor only the endorsements addressed to them.
export interface ReviewScope {
  type: "admin_approval" | "instructor_endorsement";
  recipientId: string | null;
  entity: string;
}

interface ReviewRow {
  id: string;
  reservationId: string;
  currentRound: boolean;
  userId: string;
  recipientId: string | null;
  applicant: string;
  activity: string;
  attendees: number | null;
  startsAt: Date;
  endsAt: Date;
  deadline: Date;
  requestedAt: Date;
  decidedAt: Date | null;
  decidedBy: string | null;
  reason: string | null;
  status: ReviewStatus;
  reservationStatus: string;
  followUpRemaining: number | null;
  hasFollowUpHistory: boolean;
  assignedFollowUp: { noteId: string; remainingReviews: number; counted: boolean } | null;
  trainingPending: boolean;
  training: boolean;
  reviews: { id: string; type: string; status: ReviewStatus }[];
}

@Injectable()
export class ReviewRepository {
  async laboratories(transaction: ReservationTransaction, actorId: string, scope: ReviewScope) {
  if (scope.recipientId === null) {
    return (await sql<{ id: string; publicId: string; name: string }>`
      select id::text, public_id as "publicId", name from public.laboratories where ${laboratoryAdminScope("laboratories", actorId)} order by name, id
    `.execute(transaction)).rows;
  }
  // An instructor sees the laboratories where an activity names them as the endorsing instructor.
  const { rows: all } = await sql<{ id: string; name: string; schema_name: string }>`
    select id::text, name, schema_name from public.laboratories order by name, id
  `.execute(transaction);
  const assigned: { id: string; name: string }[] = [];
  for (const { id, name, schema_name: schema } of all) {
    const { rows: [row] } = await sql<{ found: boolean }>`
      select exists (select 1 from ${sql.table(`${schema}.activity_rules`)} where instructor_id = ${actorId}) as found
    `.execute(transaction);
    if (row.found) assigned.push({ id, name });
  }
  return assigned;
}

  async read(transaction: ReservationTransaction, schema: string, filter: { id: string } | { status: string; now: Date }, scope: ReviewScope) {
    const requests = sql.table(`${schema}.requests`);
    const notes = sql.table(`${schema}.follow_up_notes`);
    const administrative = scope.type === "admin_approval";
    const pending = sql`request.status = 'on_hold' and request.reservation_revision = reservation.revision
      and reservation.status in ('pending_approval', 'pending_training_approval')
      and ${approvalDeadline(schema)} > ${"now" in filter ? filter.now : null}`;
    const where = "id" in filter ? sql`request.id = ${filter.id}`
      : filter.status === "pending" ? pending : sql`not (${pending})`;
    return (await sql<ReviewRow>`
      select request.id::text, reservation.id::text as "reservationId", reservation.user_id::text as "userId",
        request.recipient_id::text as "recipientId", applicant.full_name as applicant, activity.name as activity,
        request.reservation_revision = reservation.revision as "currentRound",
        reservation.type = 'training' as training,
        (reservation.training_reservation_id is not null and
          prerequisite.status not in ('confirmed', 'in_progress', 'completed')) as "trainingPending",
        reservation.registered_attendees as attendees, case when movement.revision is not null then 'confirmed' else reservation.status end as "reservationStatus",
        (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} as "startsAt",
        (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as "endsAt",
        case when movement.revision is not null then coalesce(movement.previous_approval_expires_at,
          least((slot.date + slot.start_time) at time zone ${laboratoryTimeZone}, request.created_at + interval '24 hours'))
          else ${approvalDeadline(schema)} end as deadline,
        request.created_at as "requestedAt", request.decided_at as "decidedAt",
        request.decided_by::text as "decidedBy", request.recipient_note as reason, request.status,
        ${administrative ? sql`(select note.remaining_requests from ${notes} note
           where note.user_id = reservation.user_id and note.remaining_requests > 0 order by note.id limit 1)` : sql`null`} as "followUpRemaining",
        ${administrative ? sql`exists (select 1 from ${notes} note
           where note.user_id = reservation.user_id)` : sql`false`} as "hasFollowUpHistory",
        ${administrative ? sql`case when assigned_note.id is not null then json_build_object(
          'noteId', assigned_note.id::text, 'remainingReviews', assigned_note.remaining_requests,
          'counted', coalesce(follow_up_decision.id = request.id, false)) end` : sql`null`} as "assignedFollowUp",
        (select json_agg(json_build_object('id', other.id::text, 'type', other.type, 'status', other.status) order by other.type, other.id)
           from ${requests} other where other.reservation_id = reservation.id and other.reservation_revision = request.reservation_revision
           and other.type in ('admin_approval', 'instructor_endorsement')) as reviews
      from ${requests} request
      join ${sql.table(`${schema}.reservations`)} reservation on reservation.id = request.reservation_id
      left join ${sql.table(`${schema}.reservations`)} prerequisite on prerequisite.id = reservation.training_reservation_id
      join public.users applicant on applicant.id = reservation.user_id
      ${administrative ? sql`
        left join ${sql.table(`${schema}.follow_up_reservations`)} assignment on assignment.reservation_id = reservation.id
        left join ${requests} follow_up_decision on follow_up_decision.id = assignment.decided_request_id
        left join ${notes} assigned_note on assigned_note.id = assignment.note_id
          and (follow_up_decision.id is null or request.reservation_revision <= follow_up_decision.reservation_revision)
      ` : sql``}
      left join ${sql.table(`${schema}.reservation_reschedulings`)} movement
        on movement.reservation_id = reservation.id and movement.revision = request.reservation_revision + 1
      join ${sql.table(`${schema}.time_slots`)} slot on slot.id = coalesce(movement.previous_slot_id, reservation.time_slot_id)
      join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
      join ${sql.table(`${schema}.activities`)} activity on activity.id = rule.activity_id
      where request.type = ${scope.type}
        ${scope.recipientId === null ? sql`` : sql`and request.recipient_id = ${scope.recipientId}`} and (${where})
      order by ${"status" in filter && filter.status === "resolved"
        ? sql`coalesce(request.decided_at, reservation.updated_at) desc, request.id desc`
        : sql`slot.date, slot.start_time, request.id`}
    `.execute(transaction)).rows;
  }

  async decide(transaction: ReservationTransaction, schema: string, review: ReviewRow, status: "approved" | "rejected",
    reason: string | null, actorId: string, now: Date) {
    const requests = sql.table(`${schema}.requests`);
    await sql`update ${requests} set status = ${status}, recipient_note = ${reason},
      decided_by = ${actorId}, decided_at = ${now} where id = ${review.id}`.execute(transaction);
    if (status === "rejected") {
      await sql`update ${requests} set status = 'completed' where reservation_id = ${review.reservationId}
        and reservation_revision = (select reservation_revision from ${requests} where id = ${review.id})
        and status = 'on_hold' and type in ('admin_approval', 'instructor_endorsement')`.execute(transaction);
    }
    const reservationStatus = status === "rejected" ? "rejected" : !review.trainingPending && review.reviews
      .filter(({ id }) => id !== review.id).every((entry) => entry.status === "approved")
      ? "confirmed" : review.reservationStatus;
    if (reservationStatus !== review.reservationStatus) {
      const { rows: [reservation] } = await sql<{ revision: number; slotId: string }>`
        update ${sql.table(`${schema}.reservations`)} set status = ${reservationStatus},
        confirmed_at = ${reservationStatus === "confirmed" ? now : null},
        qr_code_hash = null where id = ${review.reservationId}
        returning revision, time_slot_id::text as "slotId"`.execute(transaction);
      if (reservationStatus === "confirmed") {
        await issueReservationCredential(transaction, schema, review.reservationId, reservation.revision);
      } else {
        await queueWaitlistRelease(transaction, schema, reservation.slotId, now);
      }
    }
    return reservationStatus;
  }

  async confirmDependentPractices(tx: ReservationTransaction, schema: string, trainingId: string, actor: string, now: Date) {
    const { rows } = await sql<{ id: string; userId: string; revision: number }>`
      update ${sql.table(`${schema}.reservations`)} practice
      set status = 'confirmed', confirmed_at = ${now}, qr_code_hash = null
      where practice.training_reservation_id = ${trainingId} and practice.status = 'pending_approval'
        and practice.approval_expires_at > ${now}
        and not exists (
          select 1 from ${sql.table(`${schema}.requests`)} request
          where request.reservation_id = practice.id and request.reservation_revision = practice.revision
            and request.type in ('admin_approval', 'instructor_endorsement') and request.status <> 'approved'
        )
      returning practice.id::text, practice.user_id::text as "userId", practice.revision
    `.execute(tx);
    for (const practice of rows) {
      await issueReservationCredential(tx, schema, practice.id, practice.revision);
      await this.audit(tx, schema, actor, "reservation.training_approved", practice.id, now, "reservation");
    }
    return rows;
  }

  async audit(transaction: ReservationTransaction, schema: string, actor: string, action: string, id: string | null, now: Date, entity: string) {
    await sql`insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result, created_at)
    values (${actor}, ${action}, ${entity}, ${id}, 'success', ${now})`.execute(transaction);
  }
}
