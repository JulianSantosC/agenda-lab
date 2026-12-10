import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module";
import { ReservationsModule } from "../reservations/reservations.module";
import { ComplianceRepository } from "./domain/repositories/compliance.repository";
import { DemandRepository } from "./domain/repositories/demand.repository";
import { NoShowRepository } from "./domain/repositories/no-show.repository";
import { OccupancyRepository } from "./domain/repositories/occupancy.repository";
import { GetDemandReportUseCase } from "./domain/use-cases/get-demand-report.use-case";
import { GetFollowUpUsersUseCase } from "./domain/use-cases/get-follow-up-users.use-case";
import { GetLateEventsUseCase } from "./domain/use-cases/get-late-events.use-case";
import { GetNoShowReportUseCase } from "./domain/use-cases/get-no-show-report.use-case";
import { GetOccupancyReportUseCase } from "./domain/use-cases/get-occupancy-report.use-case";
import { KyselyComplianceRepository } from "./persistence/kysely-compliance.repository";
import { KyselyDemandRepository } from "./persistence/kysely-demand.repository";
import { KyselyNoShowRepository } from "./persistence/kysely-no-show.repository";
import { KyselyOccupancyRepository } from "./persistence/kysely-occupancy.repository";
import { ComplianceController } from "./transport/compliance.controller";
import { DemandController } from "./transport/demand.controller";
import { NoShowController } from "./transport/no-show.controller";
import { OccupancyController } from "./transport/occupancy.controller";

@Module({
  imports: [IdentityModule, ReservationsModule],
  controllers: [OccupancyController, NoShowController, ComplianceController, DemandController],
  providers: [
    { provide: OccupancyRepository, useClass: KyselyOccupancyRepository },
    { provide: NoShowRepository, useClass: KyselyNoShowRepository },
    { provide: ComplianceRepository, useClass: KyselyComplianceRepository },
    { provide: DemandRepository, useClass: KyselyDemandRepository },
    GetOccupancyReportUseCase,
    GetNoShowReportUseCase,
    GetLateEventsUseCase,
    GetFollowUpUsersUseCase,
    GetDemandReportUseCase,
  ],
})
export class ReportsModule {}