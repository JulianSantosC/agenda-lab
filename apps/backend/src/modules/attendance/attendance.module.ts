import { Module } from "@nestjs/common";
import { FollowUpModule } from "../follow-up/follow-up.module";
import { IdentityModule } from "../identity/identity.module";
import { ReservationsModule } from "../reservations/reservations.module";
import { AttendanceService } from "./domain/attendance.service";
import { AttendanceRepository } from "./persistence/attendance.repository";
import { AttendanceController } from "./transport/attendance.controller";
import { EntryController } from "./transport/entry.controller";

@Module({
  imports: [IdentityModule, ReservationsModule, FollowUpModule],
  controllers: [AttendanceController, EntryController],
  providers: [AttendanceRepository, AttendanceService],
})
export class AttendanceModule {}
