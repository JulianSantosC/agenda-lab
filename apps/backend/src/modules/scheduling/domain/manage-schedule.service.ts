import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { requireLaboratoryAdmin } from "../../blocks/domain/laboratory-access";
import type { InstitutionalActor } from "../../identity/domain/services/user-identity.service";
import { EnqueueReservationEmailUseCase } from "../../notifications/domain/use-cases/enqueue-reservation-email.use-case";
import { ReservationRepository } from "../../reservations/persistence/reservation.repository";
import { WeeklyScheduleRepository, type SavedSchedule } from "../persistence/weekly-schedule.repository";
import { validateWeeklyBlocks } from "./weekly-schedule";

export interface ScheduleUpdate extends SavedSchedule {
  forceMajeureReason?: string;
  confirmation?: string;
}

@Injectable()
export class ManageScheduleService {
  constructor(
    private readonly reservations: ReservationRepository,
    private readonly schedules: WeeklyScheduleRepository,
    private readonly email: EnqueueReservationEmailUseCase,
  ) {}

  read(actor: InstitutionalActor, laboratoryId: string, activityId: string) {
    return this.reservations.transaction(async (tx) => {
      const lab = await requireLaboratoryAdmin(this.reservations, tx, actor, laboratoryId);
      const schedule = await this.schedules.read(tx, lab.schema_name, activityId);
      if (!schedule || lab.status !== "active") throw new NotFoundException("No encontramos esta actividad en un laboratorio activo a su cargo.");
      return schedule;
    });
  }

  update(actor: InstitutionalActor, laboratoryId: string, activityId: string, input: ScheduleUpdate) {
    return this.reservations.transaction(async (tx) => {
      const lab = await requireLaboratoryAdmin(this.reservations, tx, actor, laboratoryId, true);
      const schema = lab.schema_name;
      const before = await this.schedules.read(tx, schema, activityId);
      if (!before || lab.status !== "active") throw new NotFoundException("No encontramos esta actividad en un laboratorio activo a su cargo.");
      if (before.revision !== input.revision || before.ruleRevision !== input.ruleRevision) {
        throw new ConflictException("La actividad o el horario cambiaron. Vuelva a cargar la configuración antes de guardar.");
      }
      validateWeeklyBlocks(input.blocks, input.durationMinutes);
      const now = await this.reservations.clock(tx);
      const { confirmation, forceMajeureReason, ...definition } = input;
      const affected = await this.schedules.affected(tx, schema, activityId, before, definition, now);
      const token = createHash("sha256").update(JSON.stringify([laboratoryId, activityId, definition, forceMajeureReason, affected])).digest("hex");
      if (affected.length && token !== confirmation) {
        return { status: "confirmation_required" as const, confirmation: token,
          affected: affected.map(({ id, reference, status, startsAt }) => ({ id, reference, status, startsAt })) };
      }
      const newRule = !before.revision || before.durationMinutes !== definition.durationMinutes;
      const schedule = { ...definition, revision: before.revision + 1, ruleRevision: before.ruleRevision + Number(newRule) };
      if (newRule) await this.schedules.changeDuration(tx, schema, activityId, schedule.durationMinutes);
      await this.schedules.save(tx, schema, activityId, schedule);
      let cancelled = 0;
      if (forceMajeureReason) {
        const reason = `Excepción de causa mayor: ${forceMajeureReason}`;
        for (const reservation of affected) {
          // A dependent practice may have been cancelled by the training earlier in this operation.
          if (!await this.reservations.recordAdministrativeCancellation(
            tx, schema, reservation.id, actor.userId, reservation.revision, reason, now,
          )) continue;
          cancelled++;
          await this.reservations.notify(tx, schema, reservation.ownerId, reservation.id,
            `El laboratorio canceló su reserva por una causa excepcional. ${reason}`, now);
          await this.email.execute(tx, { schema, reservationId: reservation.id, event: "cancelled_by_lab",
            reason, includeCalendar: reservation.status === "confirmed" });
          const dependent = await this.reservations.cancelDependentPractices(tx, schema, reservation.id, now, actor.userId, reason);
          for (const practice of dependent.rows) {
            await this.email.execute(tx, { schema, reservationId: practice.id, event: "cancelled_by_lab",
              reason, includeCalendar: practice.wasConfirmed });
          }
          cancelled += dependent.rows.length;
        }
      }
      await this.schedules.refresh(tx, schema, activityId, schedule, now);
      await this.schedules.audit(tx, schema, actor.userId, activityId, {
        previousRevision: before.revision, revision: schedule.revision, previousDuration: before.durationMinutes,
        durationMinutes: schedule.durationMinutes, blocks: schedule.blocks, exceptions: schedule.exceptions,
        forceMajeureReason: forceMajeureReason ?? null, cancelled,
      });
      return { status: "saved" as const, schedule, cancelled };
    });
  }
}
