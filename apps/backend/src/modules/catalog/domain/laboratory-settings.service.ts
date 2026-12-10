import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { isLaboratoryAdmin, type InstitutionalActor } from "../../identity/domain/services/user-identity.service";
import { ReservationRepository } from "../../reservations/persistence/reservation.repository";
import { CatalogRepository } from "../persistence/catalog.repository";

@Injectable()
export class LaboratorySettingsService {
  constructor(private readonly reservations: ReservationRepository, private readonly catalog: CatalogRepository) {}

  dailyLimit(laboratoryId: string, actor: InstitutionalActor, limit?: number) {
    if (!isLaboratoryAdmin(actor.role)) throw new ForbiddenException("Su rol no permite configurar el laboratorio.");
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.reservations.laboratory(transaction, laboratoryId, limit !== undefined);
      if (!lab || !lab.administratorIds.includes(actor.userId)) throw new NotFoundException("No encontramos un laboratorio a su cargo.");
      if (limit !== undefined && lab.daily_limit !== limit) {
        await this.catalog.updateDailyLimit(transaction, laboratoryId, lab.schema_name, actor.userId, lab.daily_limit, limit);
      }
      return { dailyReservationLimit: limit ?? lab.daily_limit };
    });
  }
}
