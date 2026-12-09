import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { IdentityModule } from "../identity/identity.module";
import { ReservationsModule } from "../reservations/reservations.module";
import { LaboratorySettingsService } from "./domain/laboratory-settings.service";
import { CatalogRepository } from "./persistence/catalog.repository";
import { CatalogController } from "./transport/catalog.controller";
import { LaboratorySettingsController } from "./transport/laboratory-settings.controller";

import { ManagedActivitiesService } from "./domain/services/managed-activities.service";
import { ManagedActivitiesRepository } from "./persistence/managed-activities.repository";
import { ManagedActivitiesController } from "./transport/http/controllers/managed-activities.controller";

@Module({
  imports: [DatabaseModule, IdentityModule, ReservationsModule],
  controllers: [CatalogController, LaboratorySettingsController, ManagedActivitiesController],
  providers: [CatalogRepository, LaboratorySettingsService, ManagedActivitiesRepository, ManagedActivitiesService],
})
export class CatalogModule {}
