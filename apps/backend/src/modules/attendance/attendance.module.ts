import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module";
import { ReservationsModule } from "../reservations/reservations.module";
import { AttendanceService } from "./domain/attendance.service";
import { AttendanceRepository } from "./persistence/attendance.repository";
import { AttendanceController } from "./transport/attendance.controller";

@Module({
  imports: [IdentityModule, ReservationsModule],
  controllers: [AttendanceController],
  providers: [AttendanceRepository, AttendanceService],
})
export class AttendanceModule {}
