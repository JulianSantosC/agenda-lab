import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { AvailabilityService } from "./domain/availability.service";
import { AvailabilityRepository } from "./persistence/availability.repository";

@Module({
  imports: [DatabaseModule],
  providers: [AvailabilityService, AvailabilityRepository],
  exports: [AvailabilityService],
})
export class SchedulingModule {}
