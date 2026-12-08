import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ReservationsModule } from "../reservations/reservations.module";
import { BlocksRepository } from "./domain/repositories/blocks.repository";
import { CreateBlockUseCase } from "./domain/use-cases/create-block.use-case";
import { ListBlocksUseCase } from "./domain/use-cases/list-blocks.use-case";
import { RemoveBlockUseCase } from "./domain/use-cases/remove-block.use-case";
import { KyselyBlocksRepository } from "./persistence/kysely-blocks.repository";
import { BlockController } from "./transport/block.controller";

@Module({
  imports: [IdentityModule, ReservationsModule, NotificationsModule],
  controllers: [BlockController],
  providers: [
    { provide: BlocksRepository, useClass: KyselyBlocksRepository },
    ListBlocksUseCase,
    CreateBlockUseCase,
    RemoveBlockUseCase,
  ],
})
export class BlocksModule {}
