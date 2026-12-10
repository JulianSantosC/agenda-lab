import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { sql } from "kysely";
import { FollowUpRepository } from "../follow-up/persistence/follow-up.repository";
import { EnqueueReservationEmailUseCase } from "../notifications/domain/use-cases/enqueue-reservation-email.use-case";
import { ReservationRepository } from "../reservations/persistence/reservation.repository";
import type { ReservationTransaction } from "../reservations/persistence/reservation.repository";
import { type ReviewDecision, ReviewRepository, type ReviewScope } from "./review.repository";

type Actor = { userId: string; role: string };

const adminRoles = ["Administrador del laboratorio", "laboratory_admin"];
const instructorRole = "Docente/Monitor";

@Injectable()
export class ReviewService {
  constructor(private readonly reservations: ReservationRepository, private readonly reviews: ReviewRepository,
    private readonly email: EnqueueReservationEmailUseCase, private readonly followUp: FollowUpRepository) {}

  laboratories(actor: Actor) {
    const scope = this.scope(actor);
    return this.reservations.transaction((transaction) => this.reviews.laboratories(transaction, actor.userId, scope));
  }

  read(actor: Actor, laboratoryId: string, filter: { id: string } | { status: string }) {
    return this.reservations.transaction(async (transaction) => {
      const scope = this.scope(actor);
      const schema = await this.requireLaboratory(transaction, actor, laboratoryId);
      const now = await this.reservations.clock(transaction);
      const rows = await this.reviews.read(transaction, schema, { ...filter, now }, scope);
      if ("id" in filter && !rows.length) throw new NotFoundException("No encontramos la solicitud.");
      await this.reviews.audit(transaction, schema, actor.userId,
        "id" in filter ? "review.read" : `review.list_${filter.status}`, "id" in filter ? filter.id : null, now, scope.entity);
      const results = rows.map(({ userId, hasFollowUpHistory, currentRound, assignedFollowUp, ...row }) => {
        const pending = ["pending_approval", "pending_training_approval"].includes(row.reservationStatus);
        const reservationStatus = pending && row.deadline <= now ? "expired" : row.reservationStatus;
        const canDecide = currentRound && row.status === "on_hold" && pending && row.deadline > now;
        return {
          ...row,
          reservationStatus,
          ...(hasFollowUpHistory && { followUpUserId: userId }),
          ...(assignedFollowUp && { followUp: {
            noteId: assignedFollowUp.noteId,
            remainingReviews: assignedFollowUp.remainingReviews,
            state: assignedFollowUp.counted ? "counted" : canDecide ? "pending" : "closed",
          } }),
        };
      });
      return "id" in filter ? results[0] : results;
    });
  }

  decide(actor: Actor, laboratoryId: string, id: string, decision: ReviewDecision, reason: string | null) {
    return this.reservations.transaction(async (transaction) => {
      const scope = this.scope(actor);
      const schema = await this.requireLaboratory(transaction, actor, laboratoryId);
      const [initial] = await this.reviews.read(transaction, schema, { id }, scope);
      if (!initial) throw new NotFoundException("No encontramos la solicitud.");
      await this.reservations.lockStudent(transaction, initial.userId);
      await this.requireLaboratory(transaction, actor, laboratoryId, true);
      const [review] = await this.reviews.read(transaction, schema, { id }, scope);
      if (!review) throw new NotFoundException("No encontramos la solicitud.");
      const now = await this.reservations.clock(transaction);
      const status = decision === "approve" ? "approved" : "rejected";
      if (!review.currentRound) throw new ConflictException("Esta revisión corresponde a una franja anterior.");
      if (review.status === status && review.decidedBy === actor.userId && review.reason === reason) {
        const expired = ["pending_approval", "pending_training_approval"].includes(review.reservationStatus) && review.deadline <= now;
        return { status, reservationStatus: expired ? "expired" : review.reservationStatus };
      }
      if (review.status !== "on_hold" || !["pending_approval", "pending_training_approval"].includes(review.reservationStatus) ||
          review.deadline <= now) {
        throw new ConflictException("Esta solicitud ya se resolvió o venció.");
      }
      if (status === "approved" && (review.attendees === null || review.reviews.some(({ status }) => status === "rejected" || status === "completed"))) {
        throw new ConflictException("La solicitud tiene datos o revisiones incompatibles con la aprobación.");
      }
      const reservationStatus = await this.reviews.decide(transaction, schema, review, status, reason, actor.userId, now);
      if (review.training && reservationStatus === "confirmed") {
        const practices = await this.reviews.confirmDependentPractices(transaction, schema, review.reservationId, actor.userId, now);
        for (const practice of practices) {
          await this.reservations.notify(transaction, schema, practice.userId, practice.id,
            "Se aprobó la capacitación y su reserva de práctica quedó confirmada.", now);
          await this.email.execute(transaction, { schema, reservationId: practice.id, event: "confirmed" });
        }
      }
      if (review.training && reservationStatus === "rejected") {
        const affected = await this.reservations.cancelDependentPractices(transaction, schema, review.reservationId, now, actor.userId);
        for (const practice of affected.rows) {
          await this.email.execute(transaction, { schema, reservationId: practice.id, event: "cancelled_by_lab",
            reason: affected.reason, includeCalendar: practice.wasConfirmed });
        }
      }
      if (scope.type === "admin_approval") {
        const note = await this.followUp.recordDecision(transaction, schema, review.reservationId, id, actor.userId, now);
        if (note?.remainingReviews === 0) await this.followUp.activate(transaction, schema, review.userId, now, actor.userId);
      }
      await this.reviews.audit(transaction, schema, actor.userId, `review.${status}`, id, now, scope.entity);
      const instructor = scope.type === "instructor_endorsement";
      const messages = {
        rejected: `El laboratorio rechazó su solicitud de reserva. Motivo: ${reason}`,
        instructor_rejected: `Su docente o monitor rechazó su solicitud de reserva. Motivo: ${reason}`,
        confirmed: "Su reserva quedó confirmada.",
        admin_approved: "El laboratorio aprobó su solicitud. Aún falta el aval de su docente o monitor.",
        instructor_approved: "Su docente o monitor dio el aval. Aún falta la aprobación del laboratorio.",
      };
      const event: keyof typeof messages = status === "rejected" ? (instructor ? "instructor_rejected" : "rejected") : reservationStatus === "confirmed" ? "confirmed" : (instructor ? "instructor_approved" : "admin_approved");
      await sql`insert into ${sql.table(`${schema}.notifications`)} (user_id, message, request_id, reservation_id)
        values (${review.userId}, ${review.trainingPending && status === "approved" ? "Se registró su aprobación. La práctica sigue pendiente de la capacitación." : messages[event]}, ${id}, ${review.reservationId})`.execute(transaction);
      await this.email.execute(transaction, { schema, reservationId: review.reservationId, event, reason });
      return { status, reservationStatus };
    });
  }

  // The administrator resolves the admin approvals of their laboratory; an instructor or monitor
  // resolves only the endorsements addressed to them (HU-51).
  private scope(actor: Actor): ReviewScope {
    if (adminRoles.includes(actor.role)) return { type: "admin_approval", recipientId: null, entity: "admin_review" };
    if (actor.role === instructorRole) return { type: "instructor_endorsement", recipientId: actor.userId, entity: "instructor_review" };
    throw new ForbiddenException("Esta operación está disponible para administradores de laboratorio y docentes o monitores.");
  }

  private async requireLaboratory(transaction: ReservationTransaction, actor: Actor, id: string, lock = false) {
    const scope = this.scope(actor);
    const lab = await this.reservations.laboratory(transaction, id, lock);
    // The instructor's access is limited per request, by recipient, so any existing laboratory is accepted here.
    const allowed = scope.recipientId === null ? lab?.administratorIds.includes(actor.userId) : Boolean(lab);
    if (!lab || !allowed) throw new NotFoundException("No encontramos un laboratorio a su cargo.");
    return lab.schema_name;
  }
}
