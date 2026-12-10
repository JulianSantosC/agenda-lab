import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { isLaboratoryAdmin, type InstitutionalActor } from "../../identity/domain/services/user-identity.service";
import type { ReservationRepository, ReservationTransaction } from "../../reservations/persistence/reservation.repository";

// Only the administrator of the laboratory can manage its blocks.
// Pass lock = true to serialize the operation with new bookings in that laboratory.
export async function requireLaboratoryAdmin(
  reservations: ReservationRepository,
  executor: ReservationTransaction,
  actor: InstitutionalActor,
  laboratoryId: string,
  lock = false,
) {
  const lab = await reservations.laboratory(executor, laboratoryId, lock);
  if (!lab) throw new NotFoundException("No encontramos el laboratorio.");
  if (!isLaboratoryAdmin(actor.role)) throw new ForbiddenException("Esta operación está disponible para administradores de laboratorio.");
  if (!lab.administratorIds.includes(actor.userId)) throw new NotFoundException("No encontramos un laboratorio a su cargo.");
  return lab;
}
