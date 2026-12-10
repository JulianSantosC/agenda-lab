import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ReservationsModule } from "../reservations/reservations.module";
import { ManageScheduleService } from "./domain/manage-schedule.service";
import { SchedulingModule } from "./scheduling.module";
import { ManageScheduleController } from "./transport/manage-schedule.controller";

@Module({
  imports: [IdentityModule, NotificationsModule, ReservationsModule, SchedulingModule],
  controllers: [ManageScheduleController],
  providers: [ManageScheduleService],
})
export class ScheduleManagementModule {}
