import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";

import type { InstitutionalActor } from "../../../identity/domain/services/user-identity.service";
import { EnqueueReservationEmailUseCase } from "../../../notifications/domain/use-cases/enqueue-reservation-email.use-case";
import { ReservationRepository } from "../../../reservations/persistence/reservation.repository";
import { requireLaboratoryAdmin } from "../laboratory-access";
import { BlocksRepository } from "../repositories/blocks.repository";

const MAX_BLOCK_DAYS = 366;
const DAY = 24 * 60 * 60 * 1000;

export type CreateBlockInput = {
  activityId: string | null;
  startsAt: Date;
  endsAt: Date;
  reason: string;
  // The administrator confirms that the reservations inside the range will be cancelled.
  confirmCancellations: boolean;
};

// HU-40: blocks a range for the whole laboratory or for one activity. If there are reservations
// inside the range, they are listed and, once confirmed, cancelled by the laboratory (HU-42 notice).
@Injectable()
export class CreateBlockUseCase {
  constructor(
    private readonly reservations: ReservationRepository,
    private readonly blocks: BlocksRepository,
    private readonly email: EnqueueReservationEmailUseCase,
  ) {}

  execute(actor: InstitutionalActor, laboratoryId: string, input: CreateBlockInput) {
    return this.reservations.transaction(async (transaction) => {
      // Locking the laboratory serializes this operation with new bookings, so no reservation can slip in.
      const lab = await requireLaboratoryAdmin(this.reservations, transaction, actor, laboratoryId, true);
      const schema = lab.schema_name;
      const now = await this.reservations.clock(transaction);
      if (input.endsAt <= input.startsAt) throw new BadRequestException("La fecha y hora final debe ser posterior a la inicial.");
      if (input.endsAt <= now) throw new BadRequestException("El bloqueo debe terminar en el futuro.");
      if (input.endsAt.getTime() - input.startsAt.getTime() > MAX_BLOCK_DAYS * DAY) {
        throw new BadRequestException("Un bloqueo puede durar como máximo un año.");
      }
      if (input.activityId && !(await this.blocks.activityExists(transaction, schema, input.activityId))) {
        throw new BadRequestException("Seleccione una actividad válida.");
      }
      const affected = await this.blocks.findAffectedReservations(transaction, schema, input, now);
      if (affected.length > 0 && !input.confirmCancellations) {
        // Nothing was written yet: the client shows the list and asks the administrator to confirm.
        throw new ConflictException({
          code: "block_has_reservations",
          message: "Hay reservas en el rango. Confirme para cancelarlas por el laboratorio.",
          affected: affected.map(({ ownerId: _ownerId, revision: _revision, ...reservation }) => reservation),
        });
      }
      const block = await this.blocks.create(transaction, { schema, ...input });
      for (const reservation of affected) {
        await this.reservations.recordAdministrativeCancellation(
          transaction, schema, reservation.id, actor.userId, reservation.revision, input.reason, now,
        );
        await this.reservations.notify(transaction, schema, reservation.ownerId, reservation.id,
          `El laboratorio canceló su reserva por un bloqueo de la franja. Motivo: ${input.reason}`, now);
        await this.email.execute(transaction, {
          schema, reservationId: reservation.id, event: "cancelled_by_lab",
          reason: input.reason, includeCalendar: reservation.status === "confirmed",
        });
      }
      await this.blocks.audit(transaction, schema, actor.userId, "block.created", block.id,
        { reason: input.reason, activityId: input.activityId, cancelledReservations: affected.length }, now);
      return { block, cancelledReservations: affected.length };
    });
  }
}
