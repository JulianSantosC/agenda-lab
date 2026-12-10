import { Injectable, NotFoundException } from "@nestjs/common";

import type { InstitutionalActor } from "../../../identity/domain/services/user-identity.service";
import { ReservationRepository } from "../../../reservations/persistence/reservation.repository";
import { requireLaboratoryAdmin } from "../laboratory-access";
import { BlocksRepository } from "../repositories/blocks.repository";

// HU-40: removes a block, so its slots are available again.
@Injectable()
export class RemoveBlockUseCase {
  constructor(private readonly reservations: ReservationRepository, private readonly blocks: BlocksRepository) {}

  execute(actor: InstitutionalActor, laboratoryId: string, blockId: string) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await requireLaboratoryAdmin(this.reservations, transaction, actor, laboratoryId, true);
      const now = await this.reservations.clock(transaction);
      if (!(await this.blocks.remove(transaction, lab.schema_name, blockId, now))) {
        throw new NotFoundException("No encontramos un bloqueo activo con ese identificador.");
      }
      await this.blocks.audit(transaction, lab.schema_name, actor.userId, "block.removed", blockId, {}, now);
      return { id: blockId, status: "cancelled" as const };
    });
  }
}
