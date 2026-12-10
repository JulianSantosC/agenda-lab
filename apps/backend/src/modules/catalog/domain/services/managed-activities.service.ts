import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { isLaboratoryAdmin, type InstitutionalActor } from "../../../identity/domain/services/user-identity.service";
import { EnqueueReservationEmailUseCase } from "../../../notifications/domain/use-cases/enqueue-reservation-email.use-case";
import { ReservationRepository, type ReservationTransaction } from "../../../reservations/persistence/reservation.repository";
import { WeeklyScheduleRepository } from "../../../scheduling/persistence/weekly-schedule.repository";
import { validateWeeklyBlocks } from "../../../scheduling/domain/weekly-schedule";
import { ManagedActivitiesRepository } from "../../persistence/managed-activities.repository";
import type { ActivityUpdate, ActivityRestrictions, ActivitySettings } from "../entities/managed-activity";

@Injectable()
export class ManagedActivitiesService {
  constructor(private readonly reservations: ReservationRepository, private readonly activities: ManagedActivitiesRepository,
    private readonly schedules: WeeklyScheduleRepository, private readonly email: EnqueueReservationEmailUseCase) {}

  list(id: string, actor: InstitutionalActor) {
    return this.reservations.transaction(async (tx) => {
      const lab = await this.laboratory(tx, id, actor, false);
      return {
        capacity: lab.max_capacity,
        activities: await this.activities.list(tx, lab.schema_name),
        instructors: await this.activities.instructors(tx),
      };
    }, "repeatable read");
  }

  save(id: string, actor: InstitutionalActor, data: ActivityUpdate, activityId?: string, revision?: number, confirmation?: string) {
    return this.reservations.transaction(async (tx) => {
      const lab = await this.laboratory(tx, id, actor, true);
      if (data.maxAttendees > lab.max_capacity) throw new BadRequestException(`El máximo de asistentes no puede superar el aforo de ${lab.max_capacity} personas.`);
      if (data.requiresInstructorEndorsement && (!data.instructorId || !(await this.activities.instructors(tx, data.instructorId)).length)) {
        throw new BadRequestException("Seleccione un docente o monitor activo para recibir el aval.");
      }
      const schema = lab.schema_name;
      const [before] = activityId ? await this.activities.list(tx, schema, activityId) : [];
      if (activityId && !before) throw new NotFoundException("No encontramos esta actividad en el laboratorio.");
      if (before?.cancelledAt) throw new ConflictException("La actividad está cancelada. Cree una actividad nueva para volver a ofrecerla.");
      if (before && before.revision !== revision) throw new ConflictException("La actividad cambió. Vuelva a abrirla antes de guardar.");
      const type = data.type ?? before?.type ?? "normal";
      const trainingForActivityId = data.trainingForActivityId === undefined ? before?.trainingForActivityId ?? null : data.trainingForActivityId;
      if (before && (type !== before.type || trainingForActivityId !== before.trainingForActivityId)) {
        throw new ConflictException("El tipo y la actividad asociada se fijan al crear la actividad.");
      }
      if (!before && type === "training") {
        const [practice] = trainingForActivityId ? await this.activities.list(tx, schema, trainingForActivityId) : [];
        if (!practice || practice.cancelledAt || practice.type !== "normal" || !practice.requiresTraining) {
          throw new BadRequestException("Seleccione una actividad de este laboratorio que requiera capacitación.");
        }
        if (await this.activities.hasTraining(tx, schema, practice.id)) {
          throw new ConflictException("La actividad seleccionada ya tiene una capacitación asociada.");
        }
      } else if (type === "normal" && trainingForActivityId) {
        throw new BadRequestException("Solo una capacitación puede tener una actividad asociada.");
      }
      const settings: ActivitySettings = type === "training"
        ? { ...data, type, trainingForActivityId, minAttendees: 1, requiresTraining: false,
            requiresAdminApproval: true, requiresInstructorEndorsement: false, instructorId: null }
        : { ...data, type, trainingForActivityId };
      if (settings.minAttendees > settings.maxAttendees) throw new BadRequestException("El mínimo de asistentes no puede superar el máximo.");
      const restrictions: ActivityRestrictions = {
        minBookingNoticeMinutes: data.minBookingNoticeMinutes ?? before?.minBookingNoticeMinutes ?? 0,
        maxBookingNoticeMinutes: data.maxBookingNoticeMinutes ?? before?.maxBookingNoticeMinutes ?? 10080,
        cancellationNoticeMinutes: data.cancellationNoticeMinutes ?? before?.cancellationNoticeMinutes ?? 1440,
        rescheduleNoticeMinutes: data.rescheduleNoticeMinutes ?? before?.rescheduleNoticeMinutes ?? 720,
        maxUsesPerSlot: data.maxUsesPerSlot ?? (before ? before.maxUsesPerSlot : 1),
      };
      if (restrictions.minBookingNoticeMinutes > restrictions.maxBookingNoticeMinutes) {
        throw new BadRequestException("La anticipación mínima no puede superar la anticipación máxima.");
      }
      if (await this.activities.hasName(tx, schema, data.name, activityId)) throw new ConflictException("Ya existe una actividad con este nombre.");

      const schedule = before && before.durationMinutes !== settings.durationMinutes
        ? await this.schedules.read(tx, schema, before.id) : undefined;
      if (schedule?.revision) validateWeeklyBlocks(schedule.blocks, settings.durationMinutes);
      if (before) {
        const affected = await this.activities.affected(tx, schema, before, settings, await this.reservations.clock(tx));
        const token = createHash("sha256").update(JSON.stringify([id, activityId, revision, settings, restrictions, affected])).digest("hex");
        if (affected.length && token !== confirmation) return { status: "confirmation_required", affected, confirmation: token } as const;
      }
      const activity = await this.activities.save(tx, schema, actor.userId, { ...settings, ...restrictions }, before);
      if (activity.active && !before?.active && type === "training" && trainingForActivityId) {
        await this.activities.notifyTrainingPublished(tx, schema, trainingForActivityId, activity.name);
      }
      if (schedule?.revision) {
        await this.schedules.refresh(tx, schema, activity.id, { ...schedule, durationMinutes: activity.durationMinutes },
          await this.reservations.clock(tx));
      }
      return { status: "saved", activity } as const;
    });
  }

  cancel(id: string, activityId: string, actor: InstitutionalActor, input?: { reason: string; confirmation?: string }) {
    return this.reservations.transaction(async (tx) => {
      const lab = await this.laboratory(tx, id, actor, !!input?.confirmation);
      const schema = lab.schema_name;
      const [activity] = await this.activities.list(tx, schema, activityId);
      if (!activity) throw new NotFoundException("No encontramos esta actividad en el laboratorio.");
      if (activity.cancelledAt) return { status: "cancelled", cancelledCount: 0 } as const;
      const now = await this.reservations.clock(tx);
      const bookings = await this.activities.cancellationScope(tx, schema, activityId, now, !!input?.confirmation);
      const confirmation = createHash("sha256").update(JSON.stringify([id, activityId, activity.revision, bookings])).digest("hex");
      if (!input || input.confirmation !== confirmation) {
        const affected = bookings.map(({ id, reference, startsAt, activityName, attendees }) => ({ id, reference, startsAt, activityName, attendees }));
        return { status: "confirmation_required", affected, confirmation } as const;
      }
      await this.activities.cancel(tx, schema, activityId, actor.userId, input.reason, now, bookings.map(({ id }) => id));
      for (const booking of bookings) {
        await this.reservations.recordAdministrativeCancellation(tx, schema, booking.id, actor.userId, booking.revision, input.reason, now);
        await this.reservations.notify(tx, schema, booking.ownerId, booking.id,
          `El laboratorio canceló su reserva. Motivo: ${input.reason}`, now);
        await this.email.execute(tx, { schema, reservationId: booking.id, event: "cancelled_by_lab",
          reason: input.reason, includeCalendar: booking.status === "confirmed" });
      }
      return { status: "cancelled", cancelledCount: bookings.length } as const;
    }, input?.confirmation ? undefined : "repeatable read");
  }

  private async laboratory(tx: ReservationTransaction, id: string, actor: InstitutionalActor, lock: boolean) {
    if (!isLaboratoryAdmin(actor.role)) throw new ForbiddenException("Su rol no permite gestionar actividades.");
    const lab = await this.reservations.laboratory(tx, id, lock);
    if (!lab || !lab.administratorIds.includes(actor.userId) || lab.status !== "active") {
      throw new NotFoundException("No encontramos un laboratorio activo a su cargo.");
    }
    return lab;
  }
}
