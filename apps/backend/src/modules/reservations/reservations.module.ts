import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { FollowUpModule } from "../follow-up/follow-up.module";
import { IdentityModule } from "../identity/identity.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { SchedulingModule } from "../scheduling/scheduling.module";
import { ReservationService } from "./domain/reservation.service";
import { ReservationRepository } from "./persistence/reservation.repository";
import { AgendaController } from "./transport/agenda.controller";
import { OwnReservationsController } from "./transport/own-reservations.controller";
import { ReschedulingController } from "./transport/rescheduling.controller";
import { ReservationController } from "./transport/reservation.controller";

@Module({
  imports: [DatabaseModule, IdentityModule, SchedulingModule, NotificationsModule, FollowUpModule],
  controllers: [ReservationController, OwnReservationsController, ReschedulingController, AgendaController],
  providers: [ReservationService, ReservationRepository],
  exports: [ReservationService, ReservationRepository],
})
export class ReservationsModule {}
