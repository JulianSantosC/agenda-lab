import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module";
import { ReservationsModule } from "../reservations/reservations.module";
import { WaitlistService } from "./domain/waitlist.service";
import { WaitlistRepository } from "./persistence/waitlist.repository";
import { WaitlistController } from "./transport/waitlist.controller";

@Module({
  imports: [IdentityModule, ReservationsModule],
  controllers: [WaitlistController],
  providers: [WaitlistRepository, WaitlistService],
  exports: [WaitlistService],
})
export class WaitlistsModule {}
