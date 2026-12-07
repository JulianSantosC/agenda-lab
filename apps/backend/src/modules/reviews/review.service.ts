import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { sql } from "kysely";
import { EnqueueReservationEmailUseCase } from "../notifications/domain/use-cases/enqueue-reservation-email.use-case";
import { ReservationRepository } from "../reservations/persistence/reservation.repository";
import type { ReservationTransaction } from "../reservations/persistence/reservation.repository";
import { type ReviewDecision, ReviewRepository } from "./review.repository";

type Actor = { userId: string; role: string };

@Injectable()
export class ReviewService {
  constructor(private readonly reservations: ReservationRepository, private readonly reviews: ReviewRepository,
    private readonly email: EnqueueReservationEmailUseCase) {}

  laboratories(actor: Actor) {
    this.requireRole(actor);
    return this.reservations.transaction((transaction) => this.reviews.laboratories(transaction, actor.userId));
  }

  read(actor: Actor, laboratoryId: string, filter: { id: string } | { status: string }) {
    return this.reservations.transaction(async (transaction) => {
      const schema = await this.requireLaboratory(transaction, actor, laboratoryId);
      const now = await this.reservations.clock(transaction);
      const rows = await this.reviews.read(transaction, schema, { ...filter, now });
      if ("id" in filter && !rows.length) throw new NotFoundException("No encontramos la solicitud.");
      await this.reviews.audit(transaction, schema, actor.userId,
        "id" in filter ? "review.read" : `review.list_${filter.status}`, "id" in filter ? filter.id : null, now);
      const results = rows.map(({ userId, currentRound: _currentRound, ...row }) => {
        const pending = ["pending_approval", "pending_training_approval"].includes(row.reservationStatus);
        return { ...row, reservationStatus: pending && row.deadline <= now ? "expired" : row.reservationStatus };
      });
      return "id" in filter ? results[0] : results;
    });
  }

  decide(actor: Actor, laboratoryId: string, id: string, decision: ReviewDecision, reason: string | null) {
    return this.reservations.transaction(async (transaction) => {
      const schema = await this.requireLaboratory(transaction, actor, laboratoryId);
      const [initial] = await this.reviews.read(transaction, schema, { id });
      if (!initial) throw new NotFoundException("No encontramos la solicitud.");
      await this.reservations.lockStudent(transaction, initial.userId);
      await this.requireLaboratory(transaction, actor, laboratoryId, true);
      const [review] = await this.reviews.read(transaction, schema, { id });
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
      await this.reviews.audit(transaction, schema, actor.userId, `review.${status}`, id, now);
      const event = status === "rejected" ? "rejected" : reservationStatus === "confirmed" ? "confirmed" : "admin_approved";
      const messages = {
        rejected: `El laboratorio rechazó su solicitud de reserva. Motivo: ${reason}`,
        confirmed: "Su reserva quedó confirmada.",
        admin_approved: "El laboratorio aprobó su solicitud. Aún falta el aval de su docente o monitor.",
      };
      await sql`insert into ${sql.table(`${schema}.notifications`)} (user_id, message, request_id, reservation_id)
        values (${review.userId}, ${messages[event]}, ${id}, ${review.reservationId})`.execute(transaction);
      await this.email.execute(transaction, { schema, reservationId: review.reservationId, event, reason });
      return { status, reservationStatus };
    });
  }

  private requireRole(actor: Actor) {
    if (!["Administrador del laboratorio", "laboratory_admin"].includes(actor.role)) {
      throw new ForbiddenException("Esta operación está disponible para administradores de laboratorio.");
    }
  }

  private async requireLaboratory(transaction: ReservationTransaction, actor: Actor, id: string, lock = false) {
    this.requireRole(actor);
    const lab = await this.reservations.laboratory(transaction, id, lock);
    if (!lab || lab.admin_id !== actor.userId) throw new NotFoundException("No encontramos un laboratorio a su cargo.");
    return lab.schema_name;
  }
}
