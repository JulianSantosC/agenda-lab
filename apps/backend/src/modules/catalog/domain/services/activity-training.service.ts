import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { isLaboratoryAdmin, type InstitutionalActor } from "../../../identity/domain/services/user-identity.service";
import { ReservationRepository, type ReservationTransaction } from "../../../reservations/persistence/reservation.repository";
import { ActivityTrainingRepository, type TrainingConfiguration } from "../../persistence/activity-training.repository";

@Injectable()
export class ActivityTrainingService {
  constructor(private readonly reservations: ReservationRepository, private readonly training: ActivityTrainingRepository) {}

  list(id: string, actor: InstitutionalActor) {
    return this.access(id, actor, false, async (tx, schema, capacity) => ({
      capacity, activities: await this.training.list(tx, schema),
    }));
  }

  configure(id: string, activityId: string, actor: InstitutionalActor, input?: TrainingConfiguration) {
    return this.access(id, actor, Boolean(input), async (tx, schema, capacity) => {
      const activity = (await this.training.list(tx, schema)).find((item) => item.id === activityId);
      if (!activity) throw new NotFoundException("No encontramos una actividad activa que requiera capacitación.");
      const now = await this.reservations.clock(tx);
      if (input) {
        if (input.maxAttendees > capacity) throw new BadRequestException("El cupo no puede superar el aforo del laboratorio.");
        if (input.slot) {
          const { date, startTime, endTime } = input.slot;
          const startsAt = new Date(`${date}T${startTime}:00-05:00`);
          if (!Number.isFinite(startsAt.getTime()) || !new Date(`${date}T00:00:00Z`).toISOString().startsWith(date) ||
              startsAt <= now || endTime <= startTime) {
            throw new BadRequestException("Ingrese una fecha futura y una hora de fin posterior a la hora de inicio.");
          }
          if (await this.training.overlaps(tx, schema, activityId, input.slot)) {
            throw new ConflictException("La capacitación ya tiene una franja que se cruza con ese horario.");
          }
        }
        await this.training.save(tx, schema, actor.userId, activity, input);
      }
      return { ...activity, maxAttendees: input?.maxAttendees ?? activity.maxAttendees,
        slots: await this.training.upcoming(tx, schema, activityId, now) };
    });
  }

  private access<T>(id: string, actor: InstitutionalActor, lock: boolean,
    work: (tx: ReservationTransaction, schema: string, capacity: number) => Promise<T>) {
    if (!isLaboratoryAdmin(actor.role)) throw new ForbiddenException("Su rol no permite configurar capacitaciones.");
    return this.reservations.transaction(async (tx) => {
      const lab = await this.reservations.laboratory(tx, id, lock);
      if (!lab || lab.admin_id !== actor.userId || lab.status !== "active") {
        throw new NotFoundException("No encontramos un laboratorio activo a su cargo.");
      }
      return work(tx, lab.schema_name, lab.max_capacity);
    });
  }
}
