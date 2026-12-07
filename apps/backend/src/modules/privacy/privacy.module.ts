import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { PolicyAcceptanceRepository } from "./persistence/policy-acceptance.repository";

import { PolicyController } from "./transport/policy.controller";

@Module({
  controllers: [PolicyController],
  imports: [DatabaseModule],
  providers: [PolicyAcceptanceRepository],
  exports: [PolicyAcceptanceRepository],
})
export class PrivacyModule {}
