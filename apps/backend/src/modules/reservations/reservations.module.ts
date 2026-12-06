import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { IdentityModule } from "../identity/identity.module";
import { SchedulingModule } from "../scheduling/scheduling.module";
import { ReservationService } from "./domain/reservation.service";
import { ReservationRepository } from "./persistence/reservation.repository";
import { OwnReservationsController } from "./transport/own-reservations.controller";
import { ReservationController } from "./transport/reservation.controller";

@Module({
  imports: [DatabaseModule, IdentityModule, SchedulingModule],
  controllers: [ReservationController, OwnReservationsController],
  providers: [ReservationService, ReservationRepository],
  exports: [ReservationService],
})
export class ReservationsModule {}
