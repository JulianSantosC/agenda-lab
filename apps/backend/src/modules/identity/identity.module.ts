import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { PrivacyModule } from "../privacy/privacy.module";
import { SessionRepository } from "./persistence/session.repository";
import { StudentAccessGuard } from "./transport/student-access.guard";

@Module({
  imports: [DatabaseModule, PrivacyModule],
  providers: [SessionRepository, StudentAccessGuard],
  exports: [SessionRepository, PrivacyModule],
})
export class IdentityModule {}
