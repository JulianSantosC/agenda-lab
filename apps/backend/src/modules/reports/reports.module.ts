import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module";
import { ReservationsModule } from "../reservations/reservations.module";
import { NoShowRepository } from "./domain/repositories/no-show.repository";
import { OccupancyRepository } from "./domain/repositories/occupancy.repository";
import { GetNoShowReportUseCase } from "./domain/use-cases/get-no-show-report.use-case";
import { GetOccupancyReportUseCase } from "./domain/use-cases/get-occupancy-report.use-case";
import { KyselyNoShowRepository } from "./persistence/kysely-no-show.repository";
import { KyselyOccupancyRepository } from "./persistence/kysely-occupancy.repository";
import { NoShowController } from "./transport/no-show.controller";
import { OccupancyController } from "./transport/occupancy.controller";

@Module({
  imports: [IdentityModule, ReservationsModule],
  controllers: [OccupancyController, NoShowController],
  providers: [
    { provide: OccupancyRepository, useClass: KyselyOccupancyRepository },
    { provide: NoShowRepository, useClass: KyselyNoShowRepository },
    GetOccupancyReportUseCase,
    GetNoShowReportUseCase,
  ],
})
export class ReportsModule {}