import { createHash, randomBytes, randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { practiceAttendanceActions } from "../../attendance/domain/practice-attendance";
import { canConfirmNoShow } from "../../attendance/domain/no-show";
import { FollowUpRepository } from "../../follow-up/persistence/follow-up.repository";
import { WeeklyScheduleRepository } from "../../scheduling/persistence/weekly-schedule.repository";
import { AvailabilityRepository } from "../../scheduling/persistence/availability.repository";
import type { WaitlistType } from "../../scheduling/domain/availability.service";
import { EnqueueReservationEmailUseCase } from "../../notifications/domain/use-cases/enqueue-reservation-email.use-case";
import { formatReferenceCode } from "../../notifications/domain/reservation-email";
import { INSTRUCTOR_ROLE_NAME, isLaboratoryAdmin, STUDENT_ROLE_NAME, type InstitutionalActor } from "../../identity/domain/services/user-identity.service";
import { issueReservationCredential } from "../persistence/reservation-credentials";
import { hasWaitlistPriority } from "../../waitlists/persistence/waitlist-releases";
import {
  type CancellationType, type Laboratory, type OwnReservation, type OwnReservationWithAttendance, type ReservationInput, type ReservationSummary, type ReservationTransaction,
  type ReschedulingCause, ReservationRepository,
} from "../persistence/reservation.repository";

import { findEligibleTraining, findTrainingActivity, isTrainingForActivePractice, hasLinkedTraining } from "../persistence/training-reservations";

const minute = 60_000;
const hour = 60 * minute;
const defaultCancellationNotice = 24 * hour;
const pendingApproval = ["pending_approval", "pending_training_approval"];
const bogotaDate = new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", dateStyle: "long" });
const bogotaTime = new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", timeStyle: "short" });
const bogotaDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
});
type Actor = InstitutionalActor;

interface BookingWindow {
  startsAt: Date;
  minBookingNoticeMinutes: number;
  maxBookingNoticeMinutes: number;
}

function requireBookingWindow(slot: BookingWindow, now: Date) {
  const notice = slot.startsAt.getTime() - now.getTime();
  if (notice < 0) throw new ConflictException("La franja ya comenzó. Elija otra franja.");
  if (notice < slot.minBookingNoticeMinutes * minute) {
    throw new ConflictException({ code: "minimum_notice",
      message: "Esta franja está fuera de la anticipación mínima para reservar. Elija una franja más tarde." });
  }
  if (notice > slot.maxBookingNoticeMinutes * minute) {
    throw new ConflictException({ code: "maximum_notice",
      message: "Todavía es muy pronto para reservar esta franja. Elija una fecha más cercana o vuelva a consultar más adelante." });
  }
}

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
type OwnGroupReservationItem = OwnReservationItem & Pick<OwnReservationWithAttendance, "activityId" | "actualAttendees">;

type ReschedulingSource = Awaited<ReturnType<ReservationRepository["find"]>>;
type ReschedulingResult = ReservationSummary & {
  id: string;
  revision: number;
  reference: string | null;
  status: "confirmed" | "pending_approval";
  rescheduleType: "on_time" | "late";
  approvalExpiresAt: Date | null;
  cause?: ReschedulingCause;
};

function canReschedule(source: Pick<OwnReservation, "status" | "startsAt" | "attendees">, now: Date, administrative = false) {
  return source.startsAt > now && source.attendees !== null &&
    (source.status === "confirmed" || (administrative && pendingApproval.includes(source.status)));
}

function reschedulingDeadline(source: Pick<OwnReservation, "startsAt" | "rescheduleDeadline">) {
  return source.rescheduleDeadline ?? new Date(source.startsAt.getTime() - 12 * hour);
}

@Injectable()
export class ReservationService {
  constructor(private readonly reservations: ReservationRepository, private readonly availability: AvailabilityRepository,
    private readonly email: EnqueueReservationEmailUseCase, private readonly followUp: FollowUpRepository,
    private readonly schedules: WeeklyScheduleRepository) {}

  trainingOptions(laboratoryId: string, actor: Actor, activityId: string, timeSlotId: string) {
    if (actor.role !== STUDENT_ROLE_NAME) throw new ForbiddenException("Esta operación está disponible para estudiantes.");
    return this.reservations.transaction(async (tx) => {
      const lab = await this.requireLaboratory(tx, laboratoryId, true);
      const schema = lab.schema_name;
      const now = await this.reservations.clock(tx);
      const practice = await this.reservations.slot(tx, schema, { activityId, timeSlotId, attendees: 1 });
      if (!practice?.requiresTraining || !practice.activityActive || lab.status !== "active" || practice.startsAt <= now) {
        throw new NotFoundException("No encontramos una franja de práctica que requiera capacitación.");
      }
      const training = await findTrainingActivity(tx, schema, activityId);
      if (!training) return { slots: [], existing: false };
      const existing = await findEligibleTraining(tx, schema, training.id, actor.userId, practice.startsAt, now);
      if (existing) return { slots: [], existing: true };
      await this.schedules.materialize(tx, schema, now, now, practice.startsAt, training.id);
      const candidates = await this.availability.findSlots(tx, lab, {
        activityId: training.id, attendees: 1, from: now, to: practice.startsAt, studentId: actor.userId,
      }, now, undefined, undefined, false, lab.daily_limit);
      const slots = [];
      for (const slot of candidates) {
        if (slot.unavailableReason || slot.endsAt >= practice.startsAt ||
            await this.reservations.hasOverlap(tx, actor.userId, slot.localDate, slot.startsAt, slot.endsAt, now)) continue;
        if (slot.localDate === practice.date &&
            (await this.reservations.dailyCount(tx, schema, actor.userId, slot.localDate, now)) + 1 >= lab.daily_limit) continue;
        slots.push({ id: slot.id, startsAt: slot.startsAt, endsAt: slot.endsAt });
      }
      return { slots, existing: false };
    });
  }

  private async prepareBooking(tx: ReservationTransaction, lab: Laboratory, actor: Actor, booking: ReservationInput) {
    const now = await this.reservations.clock(tx);
    const schema = lab.schema_name;
    const slot = await this.reservations.slot(tx, schema, booking);
    const group = actor.role === INSTRUCTOR_ROLE_NAME;
    if (slot?.training && !group && !booking.trainingSlotId && booking.attendees === 1) {
      const practice = await this.validate(tx, lab, actor.userId, booking, { group, asOf: now, trainingBooking: true });
      return { practice, existing: undefined, trainingQuote: undefined, standaloneTraining: true };
    }
    const training = !group && slot?.requiresTraining ? await findTrainingActivity(tx, schema, booking.activityId) : undefined;
    const existing = training && slot ? await findEligibleTraining(tx, schema, training.id, actor.userId, slot.startsAt, now) : undefined;
    const hasSelection = Boolean(training && booking.trainingSlotId && !existing);
    if (booking.trainingSlotId && !hasSelection) {
      throw new ConflictException("Cambió la capacitación requerida. Vuelva a consultar las opciones.");
    }
    const practice = await this.validate(tx, lab, actor.userId, booking, {
      group, asOf: now, trainingSatisfied: Boolean(existing) || hasSelection,
    });
    if (!hasSelection || !training || !booking.trainingSlotId) {
      return { practice, existing, trainingQuote: undefined, standaloneTraining: false };
    }
    const trainingQuote = await this.validate(tx, lab, actor.userId,
      { activityId: training.id, timeSlotId: booking.trainingSlotId, attendees: 1 },
      { group: false, asOf: now, trainingBooking: true });
    if (trainingQuote.summary.endsAt >= practice.summary.startsAt) {
      throw new ConflictException("La capacitación debe terminar antes del inicio de la práctica.");
    }
    if (trainingQuote.bookingWindow.date === practice.bookingWindow.date &&
        (await this.reservations.dailyCount(tx, schema, actor.userId, practice.bookingWindow.date, now)) + 1 >= lab.daily_limit) {
      throw new ConflictException({ code: "daily_reservation_limit",
        message: "La capacitación y la práctica cuentan por separado. Elija una capacitación en otro día." });
    }
    return { practice, existing, trainingQuote, standaloneTraining: false };
  }

  evaluate(laboratoryId: string, actor: Actor, input: ReservationInput) {
    const booking = this.bookingInput(actor, input);
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.requireLaboratory(transaction, laboratoryId);
      const { practice: { summary, followUpNoteId, now }, existing, trainingQuote } = await this.prepareBooking(transaction, lab, actor, booking);
      if (existing?.pending || trainingQuote) summary.trainingPending = true;
      if (actor.role !== STUDENT_ROLE_NAME) return summary;
      await this.followUp.audit(transaction, lab.schema_name, actor.userId, null, "follow_up.booking_context_read", now, { scope: "own" });
      return followUpNoteId ? { ...summary, requiresFollowUpReview: true } : summary;
    });
  }

  create(laboratoryId: string, actor: Actor, input: ReservationInput, operationId: string) {
    const booking = this.bookingInput(actor, input);
    const { userId } = actor;
    return this.reservations.transaction(async (transaction) => {
      await this.reservations.lockStudent(transaction, userId);
      const lab = await this.requireLaboratory(transaction, laboratoryId, true);
      const schema = lab.schema_name;
      const identity = [booking.activityId, booking.timeSlotId, booking.attendees, ...(booking.trainingSlotId ? [booking.trainingSlotId] : [])];
      const payload = JSON.stringify(booking.courseGroup ? [...identity, booking.courseGroup] : identity);
      const existing = await this.reservations.find(transaction, lab, { operationId, userId });
      if (existing) {
        if (existing.operationPayload !== payload) throw new ConflictException("Esta operación ya se usó con otros datos.");
        const receipt = this.publicReceipt(existing);
        await this.reservations.audit(transaction, schema, userId, receipt.id, "reservation.read");
        return { receipt, created: false };
      }
      const { practice: quote, existing: prerequisite, trainingQuote, standaloneTraining } = await this.prepareBooking(transaction, lab, actor, booking);
      const now = await this.reservations.clock(transaction);
      requireBookingWindow(quote.bookingWindow, now);
      await this.checkWaitlistPriority(transaction, schema, booking.timeSlotId, now);
      let trainingReservationId = prerequisite?.id;
      if (trainingQuote) {
        requireBookingWindow(trainingQuote.bookingWindow, now);
        await this.checkWaitlistPriority(transaction, schema, trainingQuote.summary.timeSlotId, now);
        const training = await this.saveBooking(transaction, schema, userId, trainingQuote, {
          id: randomUUID(), payload: JSON.stringify([trainingQuote.summary.activityId, trainingQuote.summary.timeSlotId, 1]),
        }, now, undefined, { isTraining: true });
        if (actor.role === STUDENT_ROLE_NAME) await this.enqueueInitialEmail(transaction, schema, training);
        trainingReservationId = training.id;
      }
      const receipt = await this.saveBooking(transaction, schema, userId, quote, { id: operationId, payload }, now,
        undefined, standaloneTraining ? { isTraining: true } : trainingReservationId ? { isTraining: false, reservationId: trainingReservationId,
          pending: Boolean(trainingQuote || prerequisite?.pending) } : undefined);
      if (actor.role === STUDENT_ROLE_NAME) await this.enqueueInitialEmail(transaction, schema, receipt);
      return { created: true, receipt };
    });
  }

  get(laboratoryId: string, actor: { userId: string; role: string }, locator: { id: string } | { operationId: string }) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.requireLaboratory(transaction, laboratoryId);
      const ownsLaboratory = isLaboratoryAdmin(actor.role) && lab.administratorIds.includes(actor.userId);
      const filter = "id" in locator
        ? { id: locator.id, userId: ownsLaboratory ? undefined : actor.userId }
        : { operationId: locator.operationId, userId: actor.userId };
      const row = await this.reservations.find(transaction, lab, filter);
      if (!row || ("operationId" in locator && actor.role === INSTRUCTOR_ROLE_NAME && row.reservationType !== "teaching_practice")) {
        throw new NotFoundException("No encontramos la reserva.");
      }
      const receipt = this.publicReceipt(row);
      await this.reservations.audit(transaction, lab.schema_name, actor.userId, receipt.id, "reservation.read");
      return receipt;
    });
  }

  credential(laboratoryId: string, id: string, userId: string) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.requireLaboratory(transaction, laboratoryId, true);
      const reservation = await this.reservations.find(transaction, lab, { id, userId });
      if (!reservation) throw new NotFoundException("No encontramos la reserva.");
      const now = await this.reservations.clock(transaction);
      if (reservation.status !== "confirmed" || reservation.endsAt <= now) {
        throw new ConflictException("El código QR solo está disponible para una reserva confirmada cuya franja no ha terminado.");
      }
      const token = await issueReservationCredential(transaction, lab.schema_name, id, reservation.revision);
      await this.reservations.audit(transaction, lab.schema_name, userId, id, "reservation.credential_read");
      return { token, reference: reservation.reference ?? formatReferenceCode(lab.code, id), endsAt: reservation.endsAt };
    });
  }

  listOwn(userId: string, groupsOnly: true): Promise<{ upcoming: OwnGroupReservationItem[]; past: OwnGroupReservationItem[] }>;
  listOwn(userId: string, groupsOnly?: boolean): Promise<{ upcoming: OwnReservationItem[]; past: OwnReservationItem[] }>;
  async listOwn(userId: string, groupsOnly = false) {
    const { asOf, reservations } = await this.reservations.listOwn(userId, groupsOnly);
    const upcoming: OwnReservationItem[] = [];
    const past: OwnReservationItem[] = [];
    for (const { activityId, actualAttendees, trainingLinked, ...reservation } of reservations) {
      const { endsAt } = reservation;
      const movable = !groupsOnly && !trainingLinked && canReschedule(reservation, asOf);
      const rescheduleDeadline = movable ? reschedulingDeadline(reservation) : reservation.rescheduleDeadline;
      const eligible = canCancel(reservation, asOf);
      const cancellationDeadline = eligible
        ? describeCancellation(reservation, asOf).cancellationDeadline
        : reservation.cancellationDeadline;
      const group = endsAt > asOf ? upcoming : past;
      group.push({
        ...reservation,
        ...(groupsOnly && { activityId, actualAttendees }),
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

  previewCancellation(laboratoryId: string, id: string, actor: Actor) {
    return this.reservations.transaction(async (transaction) => {
      const schema = (await this.requireLaboratory(transaction, laboratoryId)).schema_name;
      const reservation = await this.requireOwnCancellation(transaction, schema, id, actor);
      const now = await this.reservations.clock(transaction);
      this.checkCancellation(reservation, now);
      await this.reservations.audit(transaction, schema, actor.userId, id, "reservation.cancellation_preview");
      return { ...describeCancellation(reservation, now), revision: reservation.revision, ...(reservation.training && { training: true }) };
    });
  }

  cancel(laboratoryId: string, id: string, actor: Actor, expectedCancellationType: CancellationType, expectedRevision?: number) {
    const { userId } = actor;
    return this.reservations.transaction(async (transaction) => {
      await this.reservations.lockStudent(transaction, userId);
      const schema = (await this.requireLaboratory(transaction, laboratoryId, true)).schema_name;
      const reservation = await this.requireOwnCancellation(transaction, schema, id, actor);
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
      await this.cancelTrainingPractices(transaction, schema, id, now, userId);
      if (cancellationType === "late") await this.followUp.activate(transaction, schema, userId, now, userId);
      await this.email.execute(transaction, {
        schema, reservationId: id, event: status,
        cancellation: { type: cancellationType, includeCalendar: reservation.status === "confirmed" },
      });
      return { id, status, cancelledAt: now, cancellationType };
    });
  }

  agenda(laboratoryId: string, actor: Actor, date: string, dateTo: string = date) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.requireLaboratory(transaction, laboratoryId);
      this.requireAdministrator(actor, lab);
      const now = await this.reservations.clock(transaction);
      const rows = await this.reservations.listAgenda(transaction, lab, laboratoryId, date, now, actor.userId, dateTo);
      return rows.map(({ trainingLinked, ...reservation }) => ({
        ...reservation, canCancel: canCancel(reservation, now), canReschedule: !trainingLinked && canReschedule(reservation, now, true),
        canConfirmNoShow: canConfirmNoShow(reservation, now),
        attendance: reservation.attendance && {
          ...reservation.attendance, ...practiceAttendanceActions({ ...reservation, ...reservation.attendance }, now),
          ...(reservation.training && { canRecordAttendance: false, canDecidePractice: false, closedWithoutDecision: false }),
          canCheckIn: reservation.status === "confirmed" && reservation.startsAt <= now && now < reservation.endsAt
            && reservation.actualAttendees === null && reservation.practiceDecision?.result !== "do_not_proceed",
        },
      }));
    });
  }

  agendaContext(laboratoryId: string, actor: Actor, from: string, to: string) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.requireLaboratory(transaction, laboratoryId, true);
      this.requireAdministrator(actor, lab);
      const now = await this.reservations.clock(transaction);
      await this.schedules.materialize(transaction, lab.schema_name, now,
        new Date(from + "T00:00:00-05:00"), new Date(to + "T23:59:59-05:00"));
      return this.reservations.listAgendaContext(transaction, lab, from, to, now);
    });
  }

  cancelAdministratively(laboratoryId: string, id: string, actor: Actor, expectedRevision: number, reason: string) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.requireLaboratory(transaction, laboratoryId);
      this.requireAdministrator(actor, lab);
      const initial = await this.requireReservation(transaction, lab, id, actor);
      await this.reservations.lockStudent(transaction, initial.ownerId);
      const locked = await this.requireLaboratory(transaction, laboratoryId, true);
      this.requireAdministrator(actor, locked);
      const schema = locked.schema_name;
      const reservation = await this.reservations.findCancellation(transaction, schema, id);
      if (!reservation) throw new NotFoundException("No encontramos la reserva.");
      if (reservation.revision !== expectedRevision) {
        throw new ConflictException("La reserva cambió de franja. Revise el horario antes de cancelar.");
      }
      const status = "cancelled_by_lab" as const;
      if (reservation.status === status && reservation.cancelledAt && reservation.reason === reason) {
        return { id, status, cancelledAt: reservation.cancelledAt, reason };
      }
      const now = await this.reservations.clock(transaction);
      this.checkCancellation(reservation, now);
      await this.reservations.recordAdministrativeCancellation(transaction, schema, id, actor.userId, expectedRevision, reason, now);
      await this.cancelTrainingPractices(transaction, schema, id, now, actor.userId);
      await this.reservations.notify(transaction, schema, initial.ownerId, id, `El laboratorio canceló su reserva. Motivo: ${reason}`, now);
      await this.email.execute(transaction, { schema, reservationId: id, event: status, reason,
        includeCalendar: reservation.status === "confirmed" });
      return { id, status, cancelledAt: now, reason };
    });
  }

  private async cancelTrainingPractices(tx: ReservationTransaction, schema: string, id: string, now: Date, actor: string) {
    const { reason, rows } = await this.reservations.cancelDependentPractices(tx, schema, id, now, actor);
    for (const practice of rows) {
      await this.email.execute(tx, { schema, reservationId: practice.id, event: "cancelled_by_lab", reason,
        includeCalendar: practice.wasConfirmed });
    }
  }

  reschedulingAvailability(laboratoryId: string, id: string, actor: Actor, from: Date, to: Date) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.requireLaboratory(transaction, laboratoryId, true);
      const source = await this.requireReservation(transaction, lab, id, actor);
      const now = await this.reservations.clock(transaction);
      this.checkRescheduling(source, now, isLaboratoryAdmin(actor.role));
      await this.requireStandaloneRescheduling(transaction, lab.schema_name, source.id);
      const input = { activityId: source.activityId, timeSlotId: source.timeSlotId, attendees: source.attendees! };
      const group = source.reservationType === "teaching_practice";
      const current = await this.reservations.slot(transaction, lab.schema_name, input);
      if (!current || current.requiresTraining || current.training || lab.status !== "active" ||
          (!group && current.instructorEndorsement && !current.instructorId)) return { slots: [] };
      await this.schedules.materialize(transaction, lab.schema_name, now, from, to, input.activityId, true);
      const candidates = await this.availability.findSlots(transaction, lab, { ...input, from, to }, now, undefined, source);
      const slots = [];
      const dailyCounts = new Map<string, number>();
      for (const { localDate, waitlistType: _waitlistType, unavailableReason: _unavailableReason, ...slot } of candidates) {
        if (slot.startsAt >= to) break;
        let count = dailyCounts.get(localDate);
        const student = source.ownerRole === STUDENT_ROLE_NAME;
        if (student && localDate !== bogotaDay.format(source.startsAt) && count === undefined) {
          count = await this.reservations.dailyCount(transaction, lab.schema_name, source.ownerId, localDate, now, id);
          dailyCounts.set(localDate, count);
        }
        if ((count !== undefined && count >= lab.daily_limit) ||
          (student && await this.reservations.hasActiveWaitlist(transaction, lab.schema_name, source.ownerId, slot.id, now)) ||
          await this.reservations.hasOverlap(transaction, source.ownerId, localDate,
          slot.startsAt, slot.endsAt, now, { schema: lab.schema_name, id })) continue;
        slots.push(slot);
      }
      await this.reservations.audit(transaction, lab.schema_name, actor.userId, id, "reservation.rescheduling_availability");
      return { slots };
    });
  }

  previewRescheduling(laboratoryId: string, id: string, actor: Actor, timeSlotId: string, cause?: ReschedulingCause) {
    this.checkCause(actor, cause);
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.requireLaboratory(transaction, laboratoryId);
      const source = await this.requireReservation(transaction, lab, id, actor);
      const { preview } = await this.evaluateRescheduling(transaction, lab, source, timeSlotId, cause);
      await this.reservations.audit(transaction, lab.schema_name, actor.userId, id, "reservation.rescheduling_preview");
      return preview;
    });
  }

  reschedule(laboratoryId: string, id: string, actor: Actor, timeSlotId: string, operationId: string, previewToken: string,
    cause?: ReschedulingCause) {
    this.checkCause(actor, cause);
    return this.reservations.transaction(async (transaction) => {
      const initialLab = await this.requireLaboratory(transaction, laboratoryId);
      const initial = await this.requireReservation(transaction, initialLab, id, actor);
      await this.reservations.lockStudent(transaction, initial.ownerId);
      const lab = await this.requireLaboratory(transaction, laboratoryId, true);
      const schema = lab.schema_name;
      const source = await this.requireReservation(transaction, lab, id, actor);
      const stored = await this.reservations.findRescheduling<ReschedulingResult>(transaction, schema, id, operationId);
      if (stored) {
        if (stored.actorId !== actor.userId || stored.previewToken !== previewToken || stored.targetSlotId !== timeSlotId ||
            stored.result.cause !== cause) {
          throw new ConflictException("Esta operación ya se usó con otros datos.");
        }
        return stored.result;
      }
      const { preview, recipients } = await this.evaluateRescheduling(transaction, lab, source, timeSlotId, cause);
      const now = await this.reservations.clock(transaction);
      this.checkRescheduling(source, now, Boolean(cause));
    await this.requireStandaloneRescheduling(transaction, lab.schema_name, source.id);
      const { summary } = preview;
      await this.checkWaitlistPriority(transaction, schema, timeSlotId, now);
      if (summary.startsAt <= now) throw new ConflictException("La franja ya comenzó. Elija otra franja.");
      const late = this.isLateRescheduling(source, now, cause);
      if (previewToken !== preview.previewToken || late !== (preview.rescheduleType === "late")) {
        throw new ConflictException({ code: "rescheduling_preview_changed",
          message: "Cambió el horario, el plazo o las revisiones. Revise la información y confirme de nuevo." });
      }
      const revision = source.revision + 1;
      const priorExpiry = pendingApproval.includes(source.status) ? source.approvalDeadline.getTime() : now.getTime() + 24 * hour;
      const expires = summary.reviews.length ? new Date(Math.min(priorExpiry, summary.startsAt.getTime())) : null;
      const result: ReschedulingResult = { ...summary, id, revision, reference: source.reference,
        rescheduleType: preview.rescheduleType, status: expires ? "pending_approval" : "confirmed", approvalExpiresAt: expires,
        ...(cause && { cause }) };
      await this.reservations.recordRescheduling(transaction, schema, source, summary,
        { id: operationId, result, previewToken }, actor.userId, revision, now, expires, late, cause);
      if (late) await this.followUp.activate(transaction, schema, source.ownerId, now, actor.userId);
      for (const review of summary.reviews) {
        await this.reservations.requestReview(transaction, schema, id, recipients[review], review, now, revision);
      }
      const reason = cause === "laboratory" ? "Necesidad del laboratorio" : cause === "requester" ? "Solicitud de la persona responsable" : undefined;
      if (reason) {
        const timeRange = bogotaTime.formatRange(summary.startsAt, summary.endsAt);
        const message = `El laboratorio cambió su reserva para el ${bogotaDate.format(summary.startsAt)}, ${timeRange}. Motivo: ${reason}.`;
        const outcome = expires ? " La franja quedó pendiente de aprobación." : "";
        const warning = late ? " La reprogramación fue tardía y cuenta como incumplimiento." : "";
        await this.reservations.notify(transaction, schema, source.ownerId, id, message + outcome + warning, now);
      }
      await this.email.execute(transaction, { schema, reservationId: id, event: "rescheduled", reason,
        includeCalendar: !expires || source.status === "confirmed",
        rescheduling: { late, previousStartsAt: source.startsAt.toISOString(), previousEndsAt: source.endsAt.toISOString() } });
      return result;
    });
  }

  recoverRescheduling(laboratoryId: string, id: string, actor: Actor, operationId: string) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.requireLaboratory(transaction, laboratoryId);
      await this.requireReservation(transaction, lab, id, actor);
      const stored = await this.reservations.findRescheduling<ReschedulingResult>(transaction, lab.schema_name, id, operationId);
      if (!stored || stored.actorId !== actor.userId) throw new NotFoundException("No encontramos la reprogramación.");
      await this.reservations.audit(transaction, lab.schema_name, actor.userId, id, "reservation.rescheduling_read");
      return stored.result;
    });
  }

  private async requireReservation(transaction: ReservationTransaction, lab: Laboratory, id: string, actor: Actor) {
    const administrative = isLaboratoryAdmin(actor.role);
    if (administrative) this.requireAdministrator(actor, lab);
    else if (actor.role !== STUDENT_ROLE_NAME) throw new ForbiddenException("Su rol no permite reprogramar esta reserva.");
    const source = await this.reservations.find(transaction, lab, { id, userId: administrative ? undefined : actor.userId });
    if (!source) throw new NotFoundException("No encontramos la reserva.");
    return source;
  }

  private checkRescheduling(source: ReschedulingSource, now: Date, administrative: boolean) {
    if (!canReschedule(source, now, administrative) || (pendingApproval.includes(source.status) && source.approvalDeadline <= now)) {
      throw new ConflictException("Esta reserva ya no se puede reprogramar. Revise su estado, su horario y el número de asistentes.");
    }
  }

  private async evaluateRescheduling(transaction: ReservationTransaction, lab: Laboratory,
    source: ReschedulingSource, timeSlotId: string, cause?: ReschedulingCause) {
    const now = await this.reservations.clock(transaction);
    this.checkRescheduling(source, now, Boolean(cause));
    await this.requireStandaloneRescheduling(transaction, lab.schema_name, source.id);
    if (timeSlotId === source.timeSlotId) throw new ConflictException("Elija una franja distinta a la actual.");
    const { summary, recipients } = await this.validate(transaction, lab, source.ownerId,
      { activityId: source.activityId, timeSlotId, attendees: source.attendees!, courseGroup: source.courseGroup },
      { exclude: source, asOf: now, group: source.reservationType === "teaching_practice", originalDay: bogotaDay.format(source.startsAt),
        enforceDailyLimit: source.ownerRole === STUDENT_ROLE_NAME });
    const rescheduleDeadline = reschedulingDeadline(source);
    const rescheduleType = this.isLateRescheduling(source, now, cause) ? "late" as const : "on_time" as const;
    const previous = { startsAt: source.startsAt, endsAt: source.endsAt };
    const previewToken = createHash("sha256").update(JSON.stringify([
      lab.schema_name, source.id, source.revision, source.status, source.approvalDeadline, previous, summary,
      rescheduleDeadline, rescheduleType, recipients, cause,
    ])).digest("hex");
    return { preview: { previous, summary, rescheduleDeadline, rescheduleType, previewToken, ...(cause && { cause }) }, recipients };
  }

  private async requireStandaloneRescheduling(tx: ReservationTransaction, schema: string, id: string) {
    if (await hasLinkedTraining(tx, schema, id)) {
      throw new ConflictException("Para cambiar estas franjas, cancele y solicite de nuevo la capacitación o la práctica.");
    }
  }

  private async requireOwnCancellation(transaction: ReservationTransaction, schema: string, id: string, actor: Actor) {
    const row = await this.reservations.findCancellation(transaction, schema, id, actor.userId, actor.role === INSTRUCTOR_ROLE_NAME);
    if (!row) throw new NotFoundException("No encontramos la reserva.");
    return row;
  }

  private requireAdministrator(actor: Actor, lab: Laboratory) {
    if (!isLaboratoryAdmin(actor.role)) throw new ForbiddenException("Su rol no permite administrar esta reserva.");
    if (!lab.administratorIds.includes(actor.userId)) throw new NotFoundException("No encontramos un laboratorio a su cargo.");
  }

  private checkCause(actor: Actor, cause?: ReschedulingCause) {
    if (isLaboratoryAdmin(actor.role) && !cause) throw new BadRequestException("Seleccione la causa del cambio.");
    if (!isLaboratoryAdmin(actor.role) && cause) throw new BadRequestException("La causa solo se registra desde la agenda del laboratorio.");
  }

  private isLateRescheduling(source: ReschedulingSource, now: Date, cause?: ReschedulingCause) {
    return (!cause || (cause === "requester" && [STUDENT_ROLE_NAME, INSTRUCTOR_ROLE_NAME].includes(source.ownerRole))) &&
      now > reschedulingDeadline(source);
  }

  private bookingInput(actor: Actor, input: ReservationInput): ReservationInput {
    const courseGroup = input.courseGroup?.trim() || null;
    if (actor.role === INSTRUCTOR_ROLE_NAME && !courseGroup) {
      throw new BadRequestException("Ingrese el curso o grupo.");
    }
    if (actor.role !== INSTRUCTOR_ROLE_NAME && courseGroup) {
      throw new ForbiddenException("Solo docentes y monitores pueden reservar para un grupo de curso.");
    }
    return { ...input, courseGroup };
  }

  private publicReceipt(row: ReschedulingSource) {
    const { operationPayload: _payload, revision: _revision, ownerId: _ownerId, ownerRole: _ownerRole,
      reservationType: _type, approvalDeadline: _deadline, practiceDecision, trainingPending, ...receipt } = row;
    return { ...receipt, ...(trainingPending && { trainingPending }), ...(practiceDecision && { practiceDecision }) };
  }

  private checkCancellation(reservation: CancellationCandidate & { approvalDeadline: Date }, now: Date) {
    if (reservation.startsAt <= now) throw new ConflictException("La franja ya comenzó. Esta reserva no se puede cancelar.");
    if (pendingApproval.includes(reservation.status) && reservation.approvalDeadline <= now) {
      throw new ConflictException("El plazo de aprobación venció. Esta reserva no se puede cancelar.");
    }
    if (!canCancel(reservation, now)) throw new ConflictException("El estado de esta reserva ya no permite cancelarla.");
  }

  expirePending() {
    return this.reservations.expirePending(async (transaction, schema, reservationId, reason, dependent) => {
      await this.email.execute(transaction, { schema, reservationId, event: dependent ? "cancelled_by_lab" : "expired", reason });
    });
  }

  private async requireLaboratory(transaction: ReservationTransaction, id: string, lock = false) {
    const lab = await this.reservations.laboratory(transaction, id, lock);
    if (!lab) throw new NotFoundException("No encontramos el laboratorio.");
    return lab;
  }

  private async checkWaitlistPriority(transaction: ReservationTransaction, schema: string, timeSlotId: string, now: Date) {
    if (await hasWaitlistPriority(transaction, schema, timeSlotId, now)) {
      throw new ConflictException({ code: "waitlist_allocation_pending",
        message: "Estamos asignando los cupos liberados a la lista de espera. Vuelva a consultar las franjas en unos segundos." });
    }
  }

  async validateWaitlist(transaction: ReservationTransaction, lab: Laboratory, userId: string,
    input: ReservationInput & { type: WaitlistType }) {
    return this.validate(transaction, lab, userId, input, { group: false, waitlist: input.type });
  }

  validateWaitlistAllocation(transaction: ReservationTransaction, lab: Laboratory, userId: string, input: ReservationInput,
    entry: { id: string; originalDay: string }, now: Date) {
    return this.validate(transaction, lab, userId, input, {
      group: false, allocation: entry.id, originalDay: entry.originalDay, asOf: now,
    });
  }

  async createFromWaitlist(transaction: ReservationTransaction, lab: Laboratory, userId: string,
    quote: Awaited<ReturnType<ReservationService["validateWaitlistAllocation"]>>,
    now: Date, allocation: { groupId: string | null; legacyReservationId: string | null }) {
    const schema = lab.schema_name;
    const { summary } = quote;
    const { id, status } = await this.saveBooking(transaction, schema, userId, quote, {
      id: randomUUID(),
      payload: JSON.stringify([summary.activityId, summary.timeSlotId, summary.attendees]),
    }, now, allocation);
    const pending = status === "pending_approval";
    const reviews = summary.reviews.map((review) => review === "admin_approval" ? "aprobación del laboratorio" : "aval docente");
    const message = pending ? `Se asignó una franja desde la lista de espera. Su solicitud queda pendiente de ${reviews.join(" y ")}.`
      : "Su reserva desde la lista de espera quedó confirmada.";
    await this.reservations.notify(transaction, schema, userId, id, message, now);
    await this.email.execute(transaction, { schema, reservationId: id, event: pending ? "waitlist_pending" : "confirmed",
      pendingReviews: reviews });
    return id;
  }

  private async enqueueInitialEmail(transaction: ReservationTransaction, schema: string,
    receipt: Awaited<ReturnType<ReservationService["saveBooking"]>>) {
    if (receipt.status === "confirmed") {
      await this.email.execute(transaction, { schema, reservationId: receipt.id, event: "confirmed" });
      return;
    }
    const pendingReviews: string[] = receipt.reviews.map((review) =>
      review === "admin_approval" ? "aprobación del laboratorio" : "aval docente");
    if (receipt.trainingPending) pendingReviews.push("confirmación de la reserva de capacitación");
    await this.email.execute(transaction, { schema, reservationId: receipt.id, event: "booking_pending", pendingReviews });
  }

  private async saveBooking(transaction: ReservationTransaction, schema: string, userId: string,
    { summary, recipients, followUpNoteId, bookingWindow }: Awaited<ReturnType<ReservationService["validate"]>>,
    operation: { id: string; payload: string }, now: Date, allocation?: { groupId: string | null; legacyReservationId: string | null },
    training?: { isTraining: boolean; reservationId?: string; pending?: boolean }) {
    if (training?.pending) summary.trainingPending = true;
    const expires = summary.reviews.length || training?.pending ? new Date(Math.min(now.getTime() + 24 * hour, summary.startsAt.getTime())) : null;
    const { id, revision, reference } = await this.reservations.insert(transaction, schema, userId, {
      ...operation, reference: `AL-${randomBytes(8).toString("hex").toUpperCase()}`,
    }, summary, now, expires, bookingWindow.ruleId, allocation, training);
    for (const review of summary.reviews) {
      await this.reservations.requestReview(transaction, schema, id, recipients[review], review, now, revision);
    }
    if (followUpNoteId) await this.followUp.assign(transaction, schema, followUpNoteId, id, userId, now);
    await this.reservations.audit(transaction, schema, allocation ? null : userId, id,
      allocation ? "reservation.created_from_waitlist" : "reservation.created");
    return { ...summary, id, reference, status: expires ? "pending_approval" : "confirmed",
      requestedAt: now, confirmedAt: expires ? null : now, approvalExpiresAt: expires, outcomeReason: null };
  }

  private async validate(transaction: ReservationTransaction, lab: Laboratory, userId: string, input: ReservationInput,
    { exclude, asOf, group, enforceDailyLimit = !group, originalDay, waitlist, allocation, trainingSatisfied, trainingBooking }: {
      exclude?: { id: string; timeSlotId: string }; asOf?: Date; group: boolean; enforceDailyLimit?: boolean;
      trainingSatisfied?: boolean; trainingBooking?: boolean;
      originalDay?: string; waitlist?: WaitlistType; allocation?: string;
    }) {
    const now = asOf ?? await this.reservations.clock(transaction);
    const schema = lab.schema_name;
    const slot = await this.reservations.slot(transaction, schema, input);
    if (!slot) throw new NotFoundException("No encontramos esa franja para la actividad. Vuelva a consultar las franjas.");
    if (!slot.activityActive || lab.status !== "active") {
      throw new ConflictException({ code: "activity_inactive", message: "Esta actividad está inactiva. Consulte otra actividad en el catálogo." });
    }
    if (trainingBooking && slot.training && !(await isTrainingForActivePractice(transaction, schema, input.activityId))) {
      throw new ConflictException("La actividad asociada a esta capacitación ya no está disponible.");
    }
    if ((slot.requiresTraining && !trainingSatisfied) || slot.training !== Boolean(trainingBooking)) {
      throw new ConflictException({ code: "training_required", message: "Esta actividad requiere una capacitación previa. Consulte con el laboratorio cómo realizarla o acreditar la que ya completó." });
    }
    const minimum = waitlist || allocation ? 1 : slot.min;
    if (input.attendees < minimum || input.attendees > slot.max) {
      throw new BadRequestException(allocation ? `La actividad admite entre ${minimum} y ${slot.max} asistentes para esta solicitud.`
        : `Ingrese un número entero entre ${slot.min} y ${slot.max} asistentes.`);
    }
    requireBookingWindow(slot, now);
    const [open] = lab.max_capacity > 0
      ? await this.availability.findSlots(transaction, lab, { ...input, from: slot.startsAt, to: slot.endsAt, includeWaitlist: !group && !trainingBooking },
        now, input.timeSlotId, exclude, group)
      : [];
    if (!open) throw new ConflictException("La franja ya no está disponible. Elija otra franja o cambie el número de asistentes.");
    if (trainingBooking && open.availableAttendees < 1) throw new ConflictException("No hay cupo para esta capacitación.");
    if (group && open.availableAttendees < input.attendees) {
      throw new ConflictException({ code: "group_capacity_unavailable", message: "No hay cupo para su grupo en esta franja." });
    }
    if (await this.reservations.hasOverlap(transaction, userId, slot.date, slot.startsAt, slot.endsAt, now, exclude && { schema, id: exclude.id })) {
      throw new ConflictException("Ya tiene una reserva activa que se cruza con esta franja. Elija otra franja.");
    }
    if (!group && await this.reservations.hasActiveWaitlist(transaction, schema, userId, input.timeSlotId, now, allocation)) {
      throw new ConflictException({ code: "active_waitlist_entry", message: "Ya tiene una solicitud en espera para esta franja. Puede consultarla en Mis reservas." });
    }
    if (enforceDailyLimit && slot.date !== originalDay &&
      await this.reservations.dailyCount(transaction, schema, userId, slot.date, now, exclude?.id, allocation) >= lab.daily_limit) {
      throw new ConflictException({ code: "daily_reservation_limit", message: `Ya alcanzó el límite de reservas de este laboratorio para ese día (${lab.daily_limit}). Elija otro día o revise en Mis reservas si puede cancelar una reserva o retirar una solicitud en espera.` });
    }
    if (!group && slot.instructorEndorsement && !slot.instructorId) {
      throw new ConflictException("La actividad requiere aval, pero aún no tiene un docente o monitor asignado.");
    }
    if (waitlist && waitlist !== open.waitlistType) {
      throw new ConflictException({ code: "waitlist_option_changed", message: open.waitlistType
        ? "Cambió el motivo de espera. Consulte de nuevo las opciones para esta franja."
        : "Ya puede reservar esta franja. Vuelva a consultarla para continuar con la reserva." });
    }
    if (!waitlist && !allocation && open.waitlistType) {
      const message = open.waitlistType === "availability" ? "No hay cupo suficiente en esta franja."
        : `La actividad requiere al menos ${slot.min} asistentes.`;
      throw new ConflictException({ code: "waitlist_available", waitlistType: open.waitlistType, message });
    }
    const summary: ReservationSummary = {
      ...input, laboratoryName: lab.name, activityName: slot.activityName, startsAt: slot.startsAt, endsAt: slot.endsAt,
      cancellationDeadline: new Date(slot.startsAt.getTime() - slot.cancellationNoticeMinutes * minute),
      rescheduleDeadline: new Date(slot.startsAt.getTime() - slot.rescheduleNoticeMinutes * minute),
      reviews: [],
    };
    const followUpNoteId = exclude || waitlist || trainingBooking ? null : await this.followUp.availableNote(transaction, schema, userId, now);
    const assignedForReview = exclude && await this.followUp.hasPendingAssignment(transaction, schema, exclude.id);
    if (trainingBooking || slot.adminApproval || followUpNoteId || assignedForReview) summary.reviews.push("admin_approval");
    if (!group && slot.instructorEndorsement) summary.reviews.push("instructor_endorsement");
    if (slot.startsAt.getTime() === now.getTime() && (summary.reviews.length || open.waitlistType)) {
      throw new ConflictException("La franja ya comenzó y no queda tiempo para tramitar la solicitud. Elija otra franja.");
    }
    return { summary, now, followUpNoteId, bookingWindow: slot, minimum: slot.min, available: open.availableAttendees,
      recipients: { admin_approval: lab.admin_id, instructor_endorsement: slot.instructorId! } };
  }
}
