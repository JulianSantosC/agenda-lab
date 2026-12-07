import { randomBytes } from "node:crypto";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { AvailabilityRepository } from "../../scheduling/persistence/availability.repository";
import { EnqueueReservationEmailUseCase } from "../../notifications/domain/use-cases/enqueue-reservation-email.use-case";
import {
  type CancellationType, type Laboratory, type OwnReservation, type ReservationInput, type ReservationSummary, type ReservationTransaction,
  ReservationRepository,
} from "../persistence/reservation.repository";

const minute = 60_000;
const hour = 60 * minute;
const defaultCancellationNotice = 24 * hour;
const pendingApproval = ["pending_approval", "pending_training_approval"];

interface CancellationCandidate {
  status: string;
  startsAt: Date;
  cancellationDeadline: Date | null;
}

function canCancel(reservation: CancellationCandidate, now: Date) {
  return reservation.startsAt > now &&
    (reservation.status === "confirmed" || pendingApproval.includes(reservation.status));
}

function describeCancellation(reservation: CancellationCandidate, now: Date) {
  const cancellationDeadline = reservation.cancellationDeadline ??
    new Date(reservation.startsAt.getTime() - defaultCancellationNotice);
  const cancellationType: CancellationType = now > cancellationDeadline ? "late" : "on_time";
  return { cancellationDeadline, cancellationType };
}

type OwnReservationItem = OwnReservation & {
  cancellationDeadlinePassed: boolean | null;
  rescheduleDeadlinePassed: boolean | null;
  canCancel: boolean;
};

@Injectable()
export class ReservationService {
  constructor(private readonly reservations: ReservationRepository, private readonly availability: AvailabilityRepository,
    private readonly email: EnqueueReservationEmailUseCase) {}

  evaluate(laboratoryId: string, userId: string, input: ReservationInput) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.requireLaboratory(transaction, laboratoryId);
      return (await this.validate(transaction, lab, userId, input)).summary;
    });
  }

  create(laboratoryId: string, userId: string, input: ReservationInput, operationId: string) {
    return this.reservations.transaction(async (transaction) => {
      await this.reservations.lockStudent(transaction, userId);
      const lab = await this.requireLaboratory(transaction, laboratoryId, true);
      const schema = lab.schema_name;
      const payload = JSON.stringify([input.activityId, input.timeSlotId, input.attendees]);
      const existing = await this.reservations.find(transaction, lab, { operationId, userId });
      if (existing) {
        const { operationPayload, ...receipt } = existing;
        if (operationPayload !== payload) throw new ConflictException("Esta operación ya se usó con otros datos.");
        await this.reservations.audit(transaction, schema, userId, receipt.id, "reservation.read");
        return { receipt, created: false };
      }
      const { summary, recipients } = await this.validate(transaction, lab, userId, input);
      const now = await this.reservations.clock(transaction);
      if (summary.startsAt <= now) throw new ConflictException("La franja ya comenzó. Elija otra franja.");
      const expires = summary.reviews.length ? new Date(Math.min(now.getTime() + 24 * hour, summary.startsAt.getTime())) : null;
      const reference = `AL-${randomBytes(8).toString("hex").toUpperCase()}`;
      const id = await this.reservations.insert(transaction, schema, userId, { id: operationId, payload, reference }, summary, now, expires);
      for (const review of summary.reviews) {
        await this.reservations.requestReview(transaction, schema, id, recipients[review], review, now);
      }
      await this.reservations.audit(transaction, schema, userId, id, "reservation.created");
      return { created: true, receipt: {
        ...summary, id, reference, status: expires ? "pending_approval" : "confirmed",
        requestedAt: now, confirmedAt: expires ? null : now, approvalExpiresAt: expires,
      } };
    });
  }

  get(laboratoryId: string, actor: { userId: string; role: string }, locator: { id: string } | { operationId: string }) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.requireLaboratory(transaction, laboratoryId);
      const isLaboratoryAdmin = actor.role === "Administrador del laboratorio" || actor.role === "laboratory_admin";
      const ownsLaboratory = isLaboratoryAdmin && actor.userId === lab.admin_id;
      const filter = "id" in locator
        ? { id: locator.id, userId: ownsLaboratory ? undefined : actor.userId }
        : { operationId: locator.operationId, userId: actor.userId };
      const row = await this.reservations.find(transaction, lab, filter);
      if (!row) throw new NotFoundException("No encontramos la reserva.");
      const { operationPayload: _payload, ...receipt } = row;
      await this.reservations.audit(transaction, lab.schema_name, actor.userId, receipt.id, "reservation.read");
      return receipt;
    });
  }

  async listOwn(userId: string) {
    const { asOf, reservations } = await this.reservations.listOwn(userId);
    const upcoming: OwnReservationItem[] = [];
    const past: OwnReservationItem[] = [];
    for (const reservation of reservations) {
      const { endsAt, rescheduleDeadline } = reservation;
      const eligible = canCancel(reservation, asOf);
      const cancellationDeadline = eligible
        ? describeCancellation(reservation, asOf).cancellationDeadline
        : reservation.cancellationDeadline;
      const group = endsAt > asOf ? upcoming : past;
      group.push({
        ...reservation,
        cancellationDeadline,
        canCancel: eligible,
        cancellationDeadlinePassed: cancellationDeadline === null ? null : asOf > cancellationDeadline,
        rescheduleDeadlinePassed: rescheduleDeadline === null ? null : asOf > rescheduleDeadline,
      });
    }
    upcoming.sort((left, right) => left.startsAt.getTime() - right.startsAt.getTime());
    past.sort((left, right) => right.startsAt.getTime() - left.startsAt.getTime());
    return { upcoming, past };
  }

  previewCancellation(laboratoryId: string, id: string, userId: string) {
    return this.reservations.transaction(async (transaction) => {
      const schema = (await this.requireLaboratory(transaction, laboratoryId)).schema_name;
      const reservation = await this.requireOwnCancellation(transaction, schema, id, userId);
      const now = await this.reservations.clock(transaction);
      this.checkCancellation(reservation, now);
      await this.reservations.audit(transaction, schema, userId, id, "reservation.cancellation_preview");
      return describeCancellation(reservation, now);
    });
  }

  cancel(laboratoryId: string, id: string, userId: string, expectedCancellationType: CancellationType) {
    return this.reservations.transaction(async (transaction) => {
      await this.reservations.lockStudent(transaction, userId);
      const schema = (await this.requireLaboratory(transaction, laboratoryId, true)).schema_name;
      const reservation = await this.requireOwnCancellation(transaction, schema, id, userId);
      const status = "cancelled_by_user" as const;
      if (reservation.status === status && reservation.cancelledAt && reservation.cancellationType) {
        await this.reservations.audit(transaction, schema, userId, id, "reservation.cancellation_read");
        return { id, status, cancelledAt: reservation.cancelledAt, cancellationType: reservation.cancellationType };
      }
      const now = await this.reservations.clock(transaction);
      this.checkCancellation(reservation, now);
      const { cancellationType, cancellationDeadline } = describeCancellation(reservation, now);
      if (cancellationType !== expectedCancellationType) {
        throw new ConflictException({
          code: "cancellation_type_changed",
          message: "Cambió el tipo de cancelación. Revise el aviso y confirme de nuevo.",
          cancellationType,
          cancellationDeadline,
        });
      }
      await this.reservations.recordCancellation(transaction, schema, id, userId, cancellationType, now, cancellationDeadline);
      await this.email.execute(transaction, {
        schema, reservationId: id, event: status,
        cancellation: { type: cancellationType, includeCalendar: reservation.status === "confirmed" },
      });
      return { id, status, cancelledAt: now, cancellationType };
    });
  }

  private async requireOwnCancellation(transaction: ReservationTransaction, schema: string, id: string, userId: string) {
    const row = await this.reservations.findOwnCancellation(transaction, schema, id, userId);
    if (!row) throw new NotFoundException("No encontramos la reserva.");
    return row;
  }

  private checkCancellation(reservation: CancellationCandidate & { approvalDeadline: Date }, now: Date) {
    if (reservation.startsAt <= now) throw new ConflictException("La franja ya comenzó. Esta reserva no se puede cancelar.");
    if (pendingApproval.includes(reservation.status) && reservation.approvalDeadline <= now) {
      throw new ConflictException("El plazo de aprobación venció. Esta reserva no se puede cancelar.");
    }
    if (!canCancel(reservation, now)) throw new ConflictException("El estado de esta reserva ya no permite cancelarla.");
  }

  expirePending() {
    return this.reservations.expirePending(async (transaction, schema, reservationId, reason) => {
      await this.email.execute(transaction, { schema, reservationId, event: "expired", reason });
    });
  }

  private async requireLaboratory(transaction: ReservationTransaction, id: string, lock = false) {
    const lab = await this.reservations.laboratory(transaction, id, lock);
    if (!lab) throw new NotFoundException("No encontramos el laboratorio.");
    return lab;
  }

  private async validate(transaction: ReservationTransaction, lab: Laboratory, userId: string, input: ReservationInput) {
    const now = await this.reservations.clock(transaction);
    const schema = lab.schema_name;
    const slot = await this.reservations.slot(transaction, schema, input, userId);
    if (!slot) throw new NotFoundException("No encontramos esa franja para la actividad.");
    if (slot.requiresTraining || slot.training) {
      throw new ConflictException("Esta actividad requiere una capacitación previa. Por ahora AgendaLab no puede verificarla ni agendarla.");
    }
    if (input.attendees < slot.min || input.attendees > slot.max) {
      throw new BadRequestException(`Ingrese un número entero entre ${slot.min} y ${slot.max} asistentes.`);
    }
    const [open] = lab.status === "active" && lab.max_capacity > 0
      ? await this.availability.findSlots(transaction, lab, { ...input, from: slot.startsAt, to: slot.endsAt }, now, input.timeSlotId)
      : [];
    if (!open) throw new ConflictException("La franja ya no está disponible. Elija otra franja o cambie el número de asistentes.");
    if (await this.reservations.hasOverlap(transaction, userId, slot.date, slot.startsAt, slot.endsAt, now)) {
      throw new ConflictException("Ya tiene una reserva activa que se cruza con esta franja. Elija otra franja.");
    }
    if (await this.reservations.dailyCount(transaction, schema, userId, slot.date, now) >= lab.daily_limit) {
      throw new ConflictException("Ya alcanzó su límite de reservas para ese día en este laboratorio. Elija otro día.");
    }
    if (slot.instructorEndorsement && !slot.instructorId) {
      throw new ConflictException("La actividad requiere aval, pero aún no tiene un docente o monitor asignado.");
    }
    const summary: ReservationSummary = {
      ...input, laboratoryName: lab.name, activityName: slot.activityName, startsAt: slot.startsAt, endsAt: slot.endsAt,
      cancellationDeadline: new Date(slot.startsAt.getTime() - slot.cancellationNoticeMinutes * minute),
      rescheduleDeadline: new Date(slot.startsAt.getTime() - 12 * hour),
      reviews: [],
    };
    if (slot.adminApproval) summary.reviews.push("admin_approval");
    if (slot.instructorEndorsement) summary.reviews.push("instructor_endorsement");
    return { summary, recipients: { admin_approval: lab.admin_id, instructor_endorsement: slot.instructorId! } };
  }
}
