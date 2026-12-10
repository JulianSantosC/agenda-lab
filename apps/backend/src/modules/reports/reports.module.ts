import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module";
import { ReservationsModule } from "../reservations/reservations.module";
import { OccupancyRepository } from "./domain/repositories/occupancy.repository";
import { GetOccupancyReportUseCase } from "./domain/use-cases/get-occupancy-report.use-case";
import { KyselyOccupancyRepository } from "./persistence/kysely-occupancy.repository";
import { OccupancyController } from "./transport/occupancy.controller";

@Module({
  imports: [IdentityModule, ReservationsModule],
  controllers: [OccupancyController],
  providers: [
    { provide: OccupancyRepository, useClass: KyselyOccupancyRepository },
    GetOccupancyReportUseCase,
  ],
})
export class ReportsModule {}