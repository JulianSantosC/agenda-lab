import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { FollowUpRepository } from "../../follow-up/persistence/follow-up.repository";
import { isLaboratoryAdmin, type InstitutionalActor } from "../../identity/domain/services/user-identity.service";
import { ReservationRepository, type ReservationTransaction } from "../../reservations/persistence/reservation.repository";
import { AttendanceRepository } from "../persistence/attendance.repository";
import { canConfirmNoShow } from "./no-show";
import { type AttendanceCapture, type AttendanceChange, type PracticeDecisionInput, practiceAttendanceActions } from "./practice-attendance";

@Injectable()
export class AttendanceService {
  constructor(private readonly reservations: ReservationRepository, private readonly attendance: AttendanceRepository,
    private readonly followUp: FollowUpRepository) {}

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
      if (input.actualAttendees > reservation.maximumAttendees) {
        throw new BadRequestException(`Ingrese hasta ${reservation.maximumAttendees} asistentes para esta reserva.`);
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
