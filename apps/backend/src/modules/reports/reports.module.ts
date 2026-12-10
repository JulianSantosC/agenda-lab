import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module";
import { ReservationsModule } from "../reservations/reservations.module";
import { ComplianceRepository } from "./domain/repositories/compliance.repository";
import { NoShowRepository } from "./domain/repositories/no-show.repository";
import { OccupancyRepository } from "./domain/repositories/occupancy.repository";
import { GetFollowUpUsersUseCase } from "./domain/use-cases/get-follow-up-users.use-case";
import { GetLateEventsUseCase } from "./domain/use-cases/get-late-events.use-case";
import { GetNoShowReportUseCase } from "./domain/use-cases/get-no-show-report.use-case";
import { GetOccupancyReportUseCase } from "./domain/use-cases/get-occupancy-report.use-case";
import { KyselyComplianceRepository } from "./persistence/kysely-compliance.repository";
import { KyselyNoShowRepository } from "./persistence/kysely-no-show.repository";
import { KyselyOccupancyRepository } from "./persistence/kysely-occupancy.repository";
import { ComplianceController } from "./transport/compliance.controller";
import { NoShowController } from "./transport/no-show.controller";
import { OccupancyController } from "./transport/occupancy.controller";

@Module({
  imports: [IdentityModule, ReservationsModule],
  controllers: [OccupancyController, NoShowController, ComplianceController],
  providers: [
    { provide: OccupancyRepository, useClass: KyselyOccupancyRepository },
    { provide: NoShowRepository, useClass: KyselyNoShowRepository },
    { provide: ComplianceRepository, useClass: KyselyComplianceRepository },
    GetOccupancyReportUseCase, GetNoShowReportUseCase, GetLateEventsUseCase, GetFollowUpUsersUseCase,
  ],
})
export class ReportsModule {}