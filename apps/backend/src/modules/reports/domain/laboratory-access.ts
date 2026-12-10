import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { isLaboratoryAdmin, type InstitutionalActor } from "../../identity/domain/services/user-identity.service";
import type { ReservationRepository, ReservationTransaction } from "../../reservations/persistence/reservation.repository";

// Reports are only available to the administrator of the laboratory.
export async function requireLaboratoryAdmin(
  reservations: ReservationRepository,
  executor: ReservationTransaction,
  actor: InstitutionalActor,
  laboratoryId: string,
) {
  const lab = await reservations.laboratory(executor, laboratoryId);
  if (!lab) throw new NotFoundException("No encontramos el laboratorio.");
  if (!isLaboratoryAdmin(actor.role)) throw new ForbiddenException("Esta consulta está disponible para administradores de laboratorio.");
  if (!lab.administratorIds.includes(actor.userId)) throw new NotFoundException("No encontramos un laboratorio a su cargo.");
  return lab;
}