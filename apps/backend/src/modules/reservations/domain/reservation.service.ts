import { createHash, randomBytes } from "node:crypto";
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
  canReschedule: boolean;
};

type ReschedulingSource = Awaited<ReturnType<ReservationRepository["find"]>>;
type ReschedulingResult = ReservationSummary & {
  id: string;
  revision: number;
  reference: string | null;
  status: "confirmed" | "pending_approval";
  rescheduleType: "on_time" | "late";
  approvalExpiresAt: Date | null;
};

function canReschedule(source: Pick<OwnReservation, "status" | "startsAt" | "attendees">, now: Date) {
  return source.status === "confirmed" && source.startsAt > now && source.attendees !== null;
}

function reschedulingDeadline(source: Pick<OwnReservation, "startsAt" | "rescheduleDeadline">) {
  return source.rescheduleDeadline ?? new Date(source.startsAt.getTime() - 12 * hour);
}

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
        const { operationPayload, revision: _revision, ...receipt } = existing;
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
      const { operationPayload: _payload, revision: _revision, ...receipt } = row;
      await this.reservations.audit(transaction, lab.schema_name, actor.userId, receipt.id, "reservation.read");
      return receipt;
    });
  }

  async listOwn(userId: string) {
    const { asOf, reservations } = await this.reservations.listOwn(userId);
    const upcoming: OwnReservationItem[] = [];
    const past: OwnReservationItem[] = [];
    for (const reservation of reservations) {
      const { endsAt } = reservation;
      const movable = canReschedule(reservation, asOf);
      const rescheduleDeadline = movable ? reschedulingDeadline(reservation) : reservation.rescheduleDeadline;
      const eligible = canCancel(reservation, asOf);
      const cancellationDeadline = eligible
        ? describeCancellation(reservation, asOf).cancellationDeadline
        : reservation.cancellationDeadline;
      const group = endsAt > asOf ? upcoming : past;
      group.push({
        ...reservation,
        cancellationDeadline,
        canCancel: eligible,
        canReschedule: movable,
        rescheduleDeadline,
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
      return { ...describeCancellation(reservation, now), revision: reservation.revision };
    });
  }

  cancel(laboratoryId: string, id: string, userId: string, expectedCancellationType: CancellationType, expectedRevision?: number) {
    return this.reservations.transaction(async (transaction) => {
      await this.reservations.lockStudent(transaction, userId);
      const schema = (await this.requireLaboratory(transaction, laboratoryId, true)).schema_name;
      const reservation = await this.requireOwnCancellation(transaction, schema, id, userId);
      if (expectedRevision !== undefined && reservation.revision !== expectedRevision) {
        throw new ConflictException("La reserva cambió de franja. Revise el horario antes de cancelar.");
      }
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

  reschedulingAvailability(laboratoryId: string, id: string, userId: string, from: Date, to: Date) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.requireLaboratory(transaction, laboratoryId);
      const source = await this.requireOwnReservation(transaction, lab, id, userId);
      const now = await this.reservations.clock(transaction);
      this.checkRescheduling(source, now);
      const input = { activityId: source.activityId, timeSlotId: source.timeSlotId, attendees: source.attendees! };
      const current = await this.reservations.slot(transaction, lab.schema_name, input, userId);
      if (!current || current.requiresTraining || current.training || lab.status !== "active" ||
          (current.instructorEndorsement && !current.instructorId)) return { slots: [] };
      const candidates = await this.availability.findSlots(transaction, lab, { ...input, from, to }, now, undefined, source);
      const slots = [];
      const dailyCounts = new Map<string, number>();
      for (const { localDate, ...slot } of candidates) {
        if (slot.startsAt >= to) break;
        let count = dailyCounts.get(localDate);
        if (count === undefined) {
          count = await this.reservations.dailyCount(transaction, lab.schema_name, userId, localDate, now, id);
          dailyCounts.set(localDate, count);
        }
        if (count >= lab.daily_limit || await this.reservations.hasOverlap(transaction, userId, localDate,
          slot.startsAt, slot.endsAt, now, { schema: lab.schema_name, id })) continue;
        slots.push(slot);
      }
      await this.reservations.audit(transaction, lab.schema_name, userId, id, "reservation.rescheduling_availability");
      return { slots };
    });
  }

  previewRescheduling(laboratoryId: string, id: string, userId: string, timeSlotId: string) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.requireLaboratory(transaction, laboratoryId);
      const source = await this.requireOwnReservation(transaction, lab, id, userId);
      const { preview } = await this.evaluateRescheduling(transaction, lab, userId, source, timeSlotId);
      await this.reservations.audit(transaction, lab.schema_name, userId, id, "reservation.rescheduling_preview");
      return preview;
    });
  }

  reschedule(laboratoryId: string, id: string, userId: string, timeSlotId: string, operationId: string, previewToken: string) {
    return this.reservations.transaction(async (transaction) => {
      await this.reservations.lockStudent(transaction, userId);
      const lab = await this.requireLaboratory(transaction, laboratoryId, true);
      const schema = lab.schema_name;
      const source = await this.requireOwnReservation(transaction, lab, id, userId);
      const stored = await this.reservations.findRescheduling<ReschedulingResult>(transaction, schema, id, operationId);
      if (stored) {
        if (stored.previewToken !== previewToken || stored.targetSlotId !== timeSlotId) {
          throw new ConflictException("Esta operación ya se usó con otros datos.");
        }
        return stored.result;
      }
      const { preview, recipients } = await this.evaluateRescheduling(transaction, lab, userId, source, timeSlotId);
      const now = await this.reservations.clock(transaction);
      this.checkRescheduling(source, now);
      const { summary } = preview;
      if (summary.startsAt <= now) throw new ConflictException("La franja ya comenzó. Elija otra franja.");
      const late = now > preview.rescheduleDeadline;
      if (previewToken !== preview.previewToken || late !== (preview.rescheduleType === "late")) {
        throw new ConflictException({ code: "rescheduling_preview_changed",
          message: "Cambió el horario, el plazo o las revisiones. Revise la información y confirme de nuevo." });
      }
      const revision = source.revision + 1;
      const expires = summary.reviews.length ? new Date(Math.min(now.getTime() + 24 * hour, summary.startsAt.getTime())) : null;
      const result: ReschedulingResult = { ...summary, id, revision, reference: source.reference,
        rescheduleType: preview.rescheduleType, status: expires ? "pending_approval" : "confirmed", approvalExpiresAt: expires };
      await this.reservations.recordRescheduling(transaction, schema, source, summary,
        { id: operationId, result, previewToken }, userId, revision, now, expires, late);
      for (const review of summary.reviews) {
        await this.reservations.requestReview(transaction, schema, id, recipients[review], review, now, revision);
      }
      await this.email.execute(transaction, { schema, reservationId: id, event: "rescheduled",
        rescheduling: { late, previousStartsAt: source.startsAt.toISOString(), previousEndsAt: source.endsAt.toISOString() } });
      return result;
    });
  }

  recoverRescheduling(laboratoryId: string, id: string, userId: string, operationId: string) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.requireLaboratory(transaction, laboratoryId);
      await this.requireOwnReservation(transaction, lab, id, userId);
      const stored = await this.reservations.findRescheduling<ReschedulingResult>(transaction, lab.schema_name, id, operationId);
      if (!stored) throw new NotFoundException("No encontramos la reprogramación.");
      await this.reservations.audit(transaction, lab.schema_name, userId, id, "reservation.rescheduling_read");
      return stored.result;
    });
  }

  private async requireOwnReservation(transaction: ReservationTransaction, lab: Laboratory, id: string, userId: string) {
    const source = await this.reservations.find(transaction, lab, { id, userId });
    if (!source) throw new NotFoundException("No encontramos la reserva.");
    return source;
  }

  private checkRescheduling(source: ReschedulingSource, now: Date) {
    if (!canReschedule(source, now)) {
      throw new ConflictException("Esta reserva ya no se puede reprogramar. Revise su estado, su horario y el número de asistentes.");
    }
  }

  private async evaluateRescheduling(transaction: ReservationTransaction, lab: Laboratory, userId: string,
    source: ReschedulingSource, timeSlotId: string) {
    const now = await this.reservations.clock(transaction);
    this.checkRescheduling(source, now);
    if (timeSlotId === source.timeSlotId) throw new ConflictException("Elija una franja distinta a la actual.");
    const { summary, recipients } = await this.validate(transaction, lab, userId,
      { activityId: source.activityId, timeSlotId, attendees: source.attendees! }, source, now);
    const rescheduleDeadline = reschedulingDeadline(source);
    const rescheduleType = now > rescheduleDeadline ? "late" as const : "on_time" as const;
    const previous = { startsAt: source.startsAt, endsAt: source.endsAt };
    const previewToken = createHash("sha256").update(JSON.stringify([
      lab.schema_name, source.id, source.revision, previous, summary, rescheduleDeadline, rescheduleType, recipients,
    ])).digest("hex");
    return { preview: { previous, summary, rescheduleDeadline, rescheduleType, previewToken }, recipients };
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

  private async validate(transaction: ReservationTransaction, lab: Laboratory, userId: string, input: ReservationInput,
    exclude?: { id: string; timeSlotId: string }, asOf?: Date) {
    const now = asOf ?? await this.reservations.clock(transaction);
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
      ? await this.availability.findSlots(transaction, lab, { ...input, from: slot.startsAt, to: slot.endsAt }, now, input.timeSlotId, exclude)
      : [];
    if (!open) throw new ConflictException("La franja ya no está disponible. Elija otra franja o cambie el número de asistentes.");
    if (await this.reservations.hasOverlap(transaction, userId, slot.date, slot.startsAt, slot.endsAt, now, exclude && { schema, id: exclude.id })) {
      throw new ConflictException("Ya tiene una reserva activa que se cruza con esta franja. Elija otra franja.");
    }
    if (await this.reservations.dailyCount(transaction, schema, userId, slot.date, now, exclude?.id) >= lab.daily_limit) {
      throw new ConflictException("Ya alcanzó su límite de reservas para ese día en este laboratorio. Elija otro día.");
    }
    if (slot.instructorEndorsement && !slot.instructorId) {
      throw new ConflictException("La actividad requiere aval, pero aún no tiene un docente o monitor asignado.");
    }
    const summary: ReservationSummary = {
      ...input, laboratoryName: lab.name, activityName: slot.activityName, startsAt: slot.startsAt, endsAt: slot.endsAt,
      cancellationDeadline: new Date(slot.startsAt.getTime() - slot.cancellationNoticeMinutes * minute),
      rescheduleDeadline: new Date(slot.startsAt.getTime() - slot.rescheduleNoticeMinutes * minute),
      reviews: [],
    };
    if (slot.adminApproval) summary.reviews.push("admin_approval");
    if (slot.instructorEndorsement) summary.reviews.push("instructor_endorsement");
    return { summary, recipients: { admin_approval: lab.admin_id, instructor_endorsement: slot.instructorId! } };
  }
}
