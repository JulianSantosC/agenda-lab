import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module";
import { ReservationsModule } from "../reservations/reservations.module";
import { SchedulingModule } from "../scheduling/scheduling.module";
import { LaboratoryWaitlistService } from "./domain/laboratory-waitlist.service";
import { WaitlistService } from "./domain/waitlist.service";
import { WaitlistRepository } from "./persistence/waitlist.repository";
import { LaboratoryWaitlistController } from "./transport/laboratory-waitlist.controller";
import { WaitlistController } from "./transport/waitlist.controller";

@Module({
  imports: [IdentityModule, ReservationsModule, SchedulingModule],
  controllers: [WaitlistController, LaboratoryWaitlistController],
  providers: [WaitlistRepository, WaitlistService, LaboratoryWaitlistService],
  exports: [WaitlistService],
})
export class WaitlistsModule {}
