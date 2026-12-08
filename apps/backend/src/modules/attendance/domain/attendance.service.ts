import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { isLaboratoryAdmin, type InstitutionalActor } from "../../identity/domain/services/user-identity.service";
import { ReservationRepository, type ReservationTransaction } from "../../reservations/persistence/reservation.repository";
import { AttendanceRepository } from "../persistence/attendance.repository";
import { type AttendanceCapture, type AttendanceChange, type PracticeDecisionInput, practiceAttendanceActions } from "./practice-attendance";

@Injectable()
export class AttendanceService {
  constructor(private readonly reservations: ReservationRepository, private readonly attendance: AttendanceRepository) {}

  capture(laboratoryId: string, id: string, actor: InstitutionalActor, input: AttendanceCapture) {
    return this.reservations.transaction(async (transaction) => {
      const { schema, reservation } = await this.lock(transaction, laboratoryId, id, actor, input);
      if (reservation.actualAttendees !== input.expectedActualAttendees) {
        const previous = await this.attendance.previousCapture(transaction, schema, id, actor.userId, input);
        if (previous) return previous;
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
      return { actualAttendees: input.actualAttendees, minimumAttendees: reservation.minimumAttendees };
    });
  }

  decide(laboratoryId: string, id: string, actor: InstitutionalActor, input: PracticeDecisionInput) {
    return this.reservations.transaction(async (transaction) => {
      const { schema, reservation } = await this.lock(transaction, laboratoryId, id, actor, input);
      const { practiceDecision, actualAttendees, minimumAttendees } = reservation;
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
      return this.attendance.recordDecision(transaction, schema, id, actor.userId, input, actualAttendees, minimumAttendees, now);
    });
  }

  private async lock(transaction: ReservationTransaction, laboratoryId: string,
    id: string, actor: InstitutionalActor, input: AttendanceChange) {
    if (!isLaboratoryAdmin(actor.role)) throw new ForbiddenException("Su rol no permite registrar la asistencia de esta reserva.");
    const lab = await this.reservations.laboratory(transaction, laboratoryId, true);
    if (!lab || lab.admin_id !== actor.userId) throw new NotFoundException("No encontramos un laboratorio a su cargo.");
    const schema = lab.schema_name;
    const reservation = await this.attendance.lockReservation(transaction, schema, id);
    if (!reservation) throw new NotFoundException("No encontramos la reserva.");
    if (reservation.revision !== input.expectedRevision) {
      throw new ConflictException("Cambió la franja de la reserva. Revise la agenda antes de continuar.");
    }
    if (!reservation.isPractice || reservation.status !== "confirmed") {
      throw new ConflictException("Esta operación está disponible para reservas de práctica confirmadas.");
    }
    return { schema, reservation };
  }

  private checkCount(input: AttendanceChange, actualAttendees: number | null) {
    if (actualAttendees !== input.expectedActualAttendees) {
      throw new ConflictException("Cambió el conteo de asistentes. Revise la reserva antes de continuar.");
    }
  }
}
