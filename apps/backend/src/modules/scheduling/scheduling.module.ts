import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { IdentityModule } from "../identity/identity.module";
import { FollowUpModule } from "../follow-up/follow-up.module";
import { AvailabilityService } from "./domain/availability.service";
import { WeeklyScheduleRepository } from "./persistence/weekly-schedule.repository";
import { AvailabilityRepository } from "./persistence/availability.repository";
import { AvailabilityController } from "./transport/availability.controller";

@Module({
  imports: [DatabaseModule, IdentityModule, FollowUpModule],
  controllers: [AvailabilityController],
  providers: [AvailabilityService, AvailabilityRepository, WeeklyScheduleRepository],
  exports: [AvailabilityService, AvailabilityRepository, WeeklyScheduleRepository],
})
export class SchedulingModule {}
