import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { IdentityModule } from "../identity/identity.module";
import { FollowUpService } from "./domain/follow-up.service";
import { FollowUpRepository } from "./persistence/follow-up.repository";
import { FollowUpController } from "./transport/follow-up.controller";

@Module({
  imports: [DatabaseModule, IdentityModule],
  controllers: [FollowUpController],
  providers: [FollowUpRepository, FollowUpService],
  exports: [FollowUpRepository],
})
export class FollowUpModule {}
