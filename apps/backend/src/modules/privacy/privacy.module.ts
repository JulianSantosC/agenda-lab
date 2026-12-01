import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { PolicyAcceptanceRepository } from "./persistence/policy-acceptance.repository";

@Module({
  imports: [DatabaseModule],
  providers: [PolicyAcceptanceRepository],
  exports: [PolicyAcceptanceRepository],
})
export class PrivacyModule {}
