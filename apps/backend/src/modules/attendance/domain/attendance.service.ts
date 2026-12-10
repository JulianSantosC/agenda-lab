import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { FollowUpRepository } from "../../follow-up/persistence/follow-up.repository";
import { isLaboratoryAdmin, type InstitutionalActor } from "../../identity/domain/services/user-identity.service";
import { ReservationRepository, type ReservationTransaction } from "../../reservations/persistence/reservation.repository";
import { readEntryCredential } from "../../reservations/persistence/reservation-credentials";
import { AttendanceRepository } from "../persistence/attendance.repository";
import { canConfirmNoShow } from "./no-show";
import { type AttendanceCapture, type AttendanceChange, type AttendanceCorrection, type PracticeDecisionInput,
  canCorrectAttendance, practiceAttendanceActions } from "./practice-attendance";

const entryMessages = {
  ready: "La reserva puede ingresar. Confirme quién llegó.",
  valid: "Ingreso registrado.",
  unknown: "El código no corresponde a una credencial de AgendaLab.",
  wrong_laboratory: "El código QR no corresponde a este laboratorio.",
  changed: "La reserva cambió de franja. Solicite el código actualizado.",
  not_confirmed: "La reserva asociada no está confirmada.",
  practice_cancelled: "La práctica no se realizará.",
  outside_slot: "El código QR se presenta fuera de la franja horaria correspondiente.",
  duplicate: "El ingreso de esta reserva ya ha sido registrado previamente. El QR conserva su validez hasta finalizar la franja y no permite duplicar el registro de asistencia.",
} as const;

@Injectable()
export class AttendanceService {
  constructor(private readonly reservations: ReservationRepository, private readonly attendance: AttendanceRepository,
    private readonly followUp: FollowUpRepository) {}

  validateEntry(laboratoryId: string, actor: InstitutionalActor, token: string) {
    return this.reservations.transaction(async (transaction) => {
      const { schema_name: schema } = await this.requireLaboratory(transaction, laboratoryId, actor, true);
      const credential = await readEntryCredential(transaction, token);
      const belongsHere = credential?.laboratoryId === laboratoryId;
      const reservation = belongsHere ? await this.attendance.lockReservation(transaction, schema, credential.reservationId) : undefined;
      const now = await this.reservations.clock(transaction);
      let result: keyof typeof entryMessages;
      if (!credential) result = "unknown";
      else if (!belongsHere) result = "wrong_laboratory";
      else if (!reservation) result = "unknown";
      else if (reservation.revision !== credential.revision) result = "changed";
      else if (reservation.status !== "confirmed") result = "not_confirmed";
      else if (now < reservation.startsAt || now >= reservation.endsAt) result = "outside_slot";
      else if (reservation.actualAttendees !== null) result = "duplicate";
      else if (reservation.practiceDecision?.result === "do_not_proceed") result = "practice_cancelled";
      else result = "ready";

      const otherLaboratory = credential && !belongsHere
        ? await this.reservations.laboratory(transaction, credential.laboratoryId) : undefined;
      const reference = reservation?.reference ?? (credential && otherLaboratory
        ? await this.attendance.reference(transaction, otherLaboratory.schema_name, credential.reservationId) : null);
      const attemptId = await this.attendance.recordEntryAttempt(transaction, schema, belongsHere ? credential.reservationId : null,
        actor.userId, now, result, reference, credential);
      const details = result === "ready" && reservation && {
        id: credential!.reservationId, laboratoryId, revision: reservation.revision, reference,
        startsAt: reservation.startsAt, endsAt: reservation.endsAt, activityName: reservation.activityName,
        responsibleName: reservation.responsibleName, courseGroup: reservation.courseGroup, attendees: reservation.attendees,
        attendance: { ...practiceAttendanceActions(reservation, now), actualAttendees: null,
          minimumAttendees: reservation.minimumAttendees, maximumAttendees: reservation.activityMaximum },
      };
      return { attemptId, result, message: entryMessages[result], attemptedAt: now, reference,
        laboratoryName: otherLaboratory?.name, ...(details && { reservation: details }) };
    });
  }

  recentEntries(laboratoryId: string, actor: InstitutionalActor) {
    return this.reservations.transaction(async (transaction) => {
      const { schema_name: schema } = await this.requireLaboratory(transaction, laboratoryId, actor);
      const recent = await this.attendance.recentEntries(transaction, schema);
      return recent.map((entry) => ({ ...entry, message: entryMessages[entry.result as keyof typeof entryMessages] }));
    });
  }

  confirmNoShow(laboratoryId: string, id: string, actor: InstitutionalActor, input: AttendanceChange) {
    return this.reservations.transaction(async (transaction) => {
      const initialLab = await this.requireLaboratory(transaction, laboratoryId, actor);
      const ownerId = await this.attendance.owner(transaction, initialLab.schema_name, id);
      if (!ownerId) throw new NotFoundException("No encontramos la reserva.");
      await this.reservations.lockStudent(transaction, ownerId);
      const { schema_name: schema } = await this.requireLaboratory(transaction, laboratoryId, actor, true);
      const reservation = await this.attendance.lockReservation(transaction, schema, id);
      if (!reservation) throw new NotFoundException("No encontramos la reserva.");
      this.checkRevision(input, reservation.revision);
      const previous = await this.attendance.noShow(transaction, schema, id);
      if (reservation.status === "no_show" && previous?.revision === input.expectedRevision &&
          previous.actualAttendees === input.expectedActualAttendees &&
          previous.confirmedBy === actor.userId) {
        return { id, status: "no_show" as const, confirmedAt: previous.confirmedAt };
      }
      this.checkCount(input, reservation.actualAttendees);
      const now = await this.reservations.clock(transaction);
      if (!canConfirmNoShow(reservation, now)) {
        throw new ConflictException("La inasistencia solo se puede confirmar después del cierre, cuando se verifica que nadie asistió.");
      }
      await this.attendance.recordNoShow(transaction, schema, id, ownerId, actor.userId, input, now);
      await this.followUp.activate(transaction, schema, ownerId, now, actor.userId);
      return { id, status: "no_show" as const, confirmedAt: now };
    });
  }

  capture(laboratoryId: string, id: string, actor: InstitutionalActor, input: AttendanceCapture) {
    return this.reservations.transaction(async (transaction) => {
      const { schema, reservation } = await this.lock(transaction, laboratoryId, id, actor, input);
      this.checkPlaces(input, reservation.maximumAttendees);
      if (reservation.actualAttendees !== input.expectedActualAttendees) {
        const previous = await this.attendance.previousCapture(transaction, schema, id, actor.userId, input);
        if (previous) {
          return { ...previous, ...(reservation.waitlistGroupId && { groupAttendees: reservation.groupAttendees }) };
        }
        this.checkCount(input, reservation.actualAttendees);
      }

      const now = await this.reservations.clock(transaction);
      if (!practiceAttendanceActions(reservation, now).canRecordAttendance) {
        throw new ConflictException("Esta reserva ya no permite registrar asistentes desde la agenda.");
      }
      if (reservation.actualAttendees !== null && input.actualAttendees <= reservation.actualAttendees) {
        throw new BadRequestException("Ingrese un número mayor que el conteo registrado.");
      }
      await this.attendance.recordAttendance(transaction, schema, id, actor.userId, input, reservation.minimumAttendees, now);
      return { actualAttendees: input.actualAttendees, minimumAttendees: reservation.minimumAttendees,
        ...(reservation.waitlistGroupId && {
          groupAttendees: (reservation.groupAttendees ?? 0) - (reservation.actualAttendees ?? 0) + input.actualAttendees,
        }) };
    });
  }

  checkIn(laboratoryId: string, id: string, actor: InstitutionalActor, input: AttendanceCapture, entryAttemptId?: string) {
    return this.reservations.transaction(async (transaction) => {
      const { schema_name: schema } = await this.requireLaboratory(transaction, laboratoryId, actor, true);
      const reservation = await this.attendance.lockReservation(transaction, schema, id);
      if (!reservation) throw new NotFoundException("No encontramos la reserva.");
      this.checkRevision(input, reservation.revision);
      this.checkPlaces(input, reservation.activityMaximum);
      if (input.attendancePlaces === undefined) throw new BadRequestException("Marque los cupos después de verificar quién llegó.");
      if (entryAttemptId && input.actualAttendees === 0) throw new BadRequestException("Confirme al menos un asistente para registrar el ingreso.");
      if (entryAttemptId && !(await this.attendance.hasEntryAttempt(transaction, schema, id, input.expectedRevision, actor.userId, entryAttemptId))) {
        throw new ConflictException("Escanee de nuevo el código QR de esta reserva.");
      }

      const now = await this.reservations.clock(transaction);
      if (reservation.status !== "confirmed") throw new ConflictException(entryMessages.not_confirmed);
      if (reservation.actualAttendees !== null) {
        const previous = await this.attendance.previousCapture(transaction, schema, id, actor.userId, input, entryAttemptId ?? null);
        if (previous && reservation.actualAttendees === input.actualAttendees) {
          return { ...previous, ...(reservation.waitlistGroupId && { groupAttendees: reservation.groupAttendees }) };
        }
        throw new ConflictException(entryMessages.duplicate);
      }
      if (now < reservation.startsAt) throw new ConflictException("No es posible registrar asistencia antes del inicio de la franja horaria");
      if (now >= reservation.endsAt) throw new ConflictException(entryAttemptId ? entryMessages.outside_slot : "La franja ya finalizó. Revise la asistencia registrada.");
      if (reservation.practiceDecision?.result === "do_not_proceed") throw new ConflictException("La práctica no se realizará.");
      await this.attendance.recordAttendance(transaction, schema, id, actor.userId, input, reservation.minimumAttendees, now, entryAttemptId ?? null);
      return { actualAttendees: input.actualAttendees, minimumAttendees: reservation.minimumAttendees,
        ...(reservation.waitlistGroupId && { groupAttendees: (reservation.groupAttendees ?? 0) + input.actualAttendees }) };
    });
  }

  correct(laboratoryId: string, id: string, actor: InstitutionalActor, input: AttendanceCorrection) {
    return this.reservations.transaction(async (transaction) => {
      const initialLab = await this.requireLaboratory(transaction, laboratoryId, actor);
      const ownerId = await this.attendance.owner(transaction, initialLab.schema_name, id);
      if (!ownerId) throw new NotFoundException("No encontramos la reserva.");
      await this.reservations.lockStudent(transaction, ownerId);
      const { schema_name: schema } = await this.requireLaboratory(transaction, laboratoryId, actor, true);
      const reservation = await this.attendance.lockReservation(transaction, schema, id);
      if (!reservation) throw new NotFoundException("No encontramos la reserva.");
      this.checkRevision(input, reservation.revision);
      const now = await this.reservations.clock(transaction);
      this.checkPlaces(input, input.attendancePlaces ? reservation.activityMaximum : reservation.maximumAttendees);
      const before = JSON.stringify(reservation.attendancePlaces ?? null);
      const after = JSON.stringify(input.attendancePlaces ?? null);
      if (reservation.actualAttendees === input.actualAttendees && before === after &&
        await this.attendance.hasCorrection(transaction, schema, id, actor.userId, input)) {
        return { actualAttendees: input.actualAttendees, minimumAttendees: reservation.minimumAttendees };
      }
      this.checkCount(input, reservation.actualAttendees);
      if (before !== JSON.stringify(input.expectedAttendancePlaces)) {
        throw new ConflictException("Cambió la asistencia registrada. Consulte de nuevo la reserva.");
      }
      if (!canCorrectAttendance(reservation, now)) {
        throw new ConflictException("Esta reserva está fuera del periodo de corrección de asistencia.");
      }
      if (reservation.attendancePlaces !== null && input.attendancePlaces === undefined) {
        throw new BadRequestException("Marque los cupos que asistieron para conservar la verificación individual.");
      }
      if (reservation.actualAttendees === input.actualAttendees && before === after) {
        throw new BadRequestException("Cambie el conteo o los cupos marcados antes de guardar la corrección.");
      }
      const voidedInfraction = await this.attendance.recordCorrection(transaction, schema, id, actor.userId, input, now, reservation.status);
      if (voidedInfraction) await this.followUp.correctOrigin(transaction, schema, ownerId, actor.userId, voidedInfraction, now);
      return { actualAttendees: input.actualAttendees, minimumAttendees: reservation.minimumAttendees };
    });
  }

  private checkPlaces(input: AttendanceCapture, maximum: number) {
    if (input.actualAttendees > maximum) throw new BadRequestException(`El número de asistentes supera el máximo permitido de ${maximum}.`);
    if (input.attendancePlaces && (input.attendancePlaces.length !== input.actualAttendees ||
      input.attendancePlaces.some((place) => place < 1 || place > maximum))) {
      throw new BadRequestException("Los cupos marcados deben corresponder al número de asistentes registrados.");
    }
    input.attendancePlaces?.sort((first, second) => first - second);
  }

  decide(laboratoryId: string, id: string, actor: InstitutionalActor, input: PracticeDecisionInput) {
    return this.reservations.transaction(async (transaction) => {
      const { schema, reservation } = await this.lock(transaction, laboratoryId, id, actor, input);
      const { practiceDecision, minimumAttendees } = reservation;
      const actualAttendees = reservation.waitlistGroupId ? reservation.groupAttendees ?? null : reservation.actualAttendees;
      if (practiceDecision?.result === input.result && practiceDecision.reason === input.reason &&
        reservation.decidedBy === actor.userId && reservation.decisionActualAttendees === input.expectedActualAttendees &&
        reservation.decisionMinimumAttendees === input.expectedMinimumAttendees) return practiceDecision;

      const now = await this.reservations.clock(transaction);
      if (actualAttendees === null || !practiceAttendanceActions(reservation, now).canDecidePractice) {
        throw new ConflictException("Esta reserva ya no tiene una decisión pendiente por mínimo de asistentes.");
      }
      this.checkCount(input, actualAttendees);
      if (minimumAttendees !== input.expectedMinimumAttendees) {
        throw new ConflictException("Cambió el mínimo de asistentes. Revíselo antes de decidir.");
      }
      return this.attendance.recordDecision(transaction, schema, id, actor.userId, input, actualAttendees, minimumAttendees, now,
        reservation.waitlistGroupId);
    });
  }

  private async lock(transaction: ReservationTransaction, laboratoryId: string,
    id: string, actor: InstitutionalActor, input: AttendanceChange) {
    const lab = await this.requireLaboratory(transaction, laboratoryId, actor, true);
    const schema = lab.schema_name;
    const reservation = await this.attendance.lockReservation(transaction, schema, id);
    if (!reservation) throw new NotFoundException("No encontramos la reserva.");
    this.checkRevision(input, reservation.revision);
    if (!reservation.isPractice || reservation.status !== "confirmed") {
      throw new ConflictException("Esta operación está disponible para reservas de práctica confirmadas.");
    }
    return { schema, reservation };
  }

  private async requireLaboratory(transaction: ReservationTransaction, laboratoryId: string, actor: InstitutionalActor, lock = false) {
    if (!isLaboratoryAdmin(actor.role)) throw new ForbiddenException("Su rol no permite registrar la asistencia de esta reserva.");
    const lab = await this.reservations.laboratory(transaction, laboratoryId, lock);
    if (!lab || !lab.administratorIds.includes(actor.userId)) throw new NotFoundException("No encontramos un laboratorio a su cargo.");
    return lab;
  }

  private checkRevision(input: AttendanceChange, revision: number) {
    if (revision !== input.expectedRevision) {
      throw new ConflictException("Cambió la franja de la reserva. Revise la agenda antes de continuar.");
    }
  }

  private checkCount(input: AttendanceChange, actualAttendees: number | null) {
    if (actualAttendees !== input.expectedActualAttendees) {
      throw new ConflictException("Cambió el conteo de asistentes. Revise la reserva antes de continuar.");
    }
  }
}
