import { Injectable } from "@nestjs/common";

import type { InstitutionalActor } from "../../../identity/domain/services/user-identity.service";
import { ReservationRepository } from "../../../reservations/persistence/reservation.repository";
import type { Block } from "../entities/block.entity";
import { requireLaboratoryAdmin } from "../laboratory-access";
import { BlocksRepository } from "../repositories/blocks.repository";

// HU-40: lists the active blocks of a laboratory.
@Injectable()
export class ListBlocksUseCase {
  constructor(private readonly reservations: ReservationRepository, private readonly blocks: BlocksRepository) {}

  execute(actor: InstitutionalActor, laboratoryId: string): Promise<Block[]> {
    return this.reservations.transaction(async (transaction) => {
      const lab = await requireLaboratoryAdmin(this.reservations, transaction, actor, laboratoryId);
      const now = await this.reservations.clock(transaction);
      return this.blocks.findActive(transaction, lab.schema_name, now);
    });
  }
}
