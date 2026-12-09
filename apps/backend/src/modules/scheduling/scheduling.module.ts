import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { IdentityModule } from "../identity/identity.module";
import { FollowUpModule } from "../follow-up/follow-up.module";
import { AvailabilityService } from "./domain/availability.service";
import { AvailabilityRepository } from "./persistence/availability.repository";
import { AvailabilityController } from "./transport/availability.controller";

@Module({
  imports: [DatabaseModule, IdentityModule, FollowUpModule],
  controllers: [AvailabilityController],
  providers: [AvailabilityService, AvailabilityRepository],
  exports: [AvailabilityService, AvailabilityRepository],
})
export class SchedulingModule {}
