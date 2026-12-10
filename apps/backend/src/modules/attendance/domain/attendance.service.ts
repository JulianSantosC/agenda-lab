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
  valid: "Código válido. Se registró la hora de ingreso. Verifique y registre quién llegó.",
  unknown: "El código no corresponde a una credencial de AgendaLab.",
  wrong_laboratory: "El código corresponde a otro laboratorio.",
  changed: "La reserva cambió de franja. Solicite el código actualizado.",
  not_confirmed: "La reserva ya no está confirmada.",
  outside_slot: "El código se presentó fuera de la franja reservada.",
  duplicate: "Ya se registró el ingreso o la asistencia de esta reserva.",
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
      else if (reservation.actualAttendees !== null || await this.attendance.hasEntry(transaction, schema, credential.reservationId, reservation.revision)) result = "duplicate";
      else result = "valid";

      await this.attendance.recordEntryAttempt(transaction, schema, belongsHere ? credential.reservationId : null,
        actor.userId, now, result, credential);
      return { result, message: entryMessages[result], ...(result === "valid" && { reservationId: credential!.reservationId, registeredAt: now }) };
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
      if (previous?.revision === input.expectedRevision && previous.actualAttendees === input.expectedActualAttendees &&
          previous.confirmedBy === actor.userId) {
        return { id, status: "no_show" as const, confirmedAt: previous.confirmedAt };
      }
      this.checkCount(input, reservation.actualAttendees);
      const now = await this.reservations.clock(transaction);
      if (!canConfirmNoShow(reservation, now)) {
        throw new ConflictException("La inasistencia solo se puede confirmar al cerrar una reserva confirmada sin asistentes registrados.");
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
      this.checkPlaces(input, reservation.maximumAttendees);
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
      if (reservation.actualAttendees === input.actualAttendees && before === after) {
        throw new BadRequestException("Cambie el conteo o los cupos marcados antes de guardar la corrección.");
      }
      const voidedInfraction = await this.attendance.recordCorrection(transaction, schema, id, actor.userId, input, now, reservation.status);
      if (voidedInfraction) await this.followUp.correctOrigin(transaction, schema, ownerId, actor.userId, voidedInfraction, now);
      return { actualAttendees: input.actualAttendees, minimumAttendees: reservation.minimumAttendees };
    });
  }

  private checkPlaces(input: AttendanceCapture, maximum: number) {
    if (input.actualAttendees > maximum) throw new BadRequestException(`Ingrese hasta ${maximum} asistentes para esta reserva.`);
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
