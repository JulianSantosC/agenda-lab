import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { IdentityModule } from "../identity/identity.module";
import { ReservationsModule } from "../reservations/reservations.module";
import { LaboratorySettingsService } from "./domain/laboratory-settings.service";
import { ManagedActivitiesService } from "./domain/services/managed-activities.service";
import { ActivityTrainingService } from "./domain/services/activity-training.service";
import { ActivityTrainingRepository } from "./persistence/activity-training.repository";
import { ActivityTrainingController } from "./transport/http/controllers/activity-training.controller";
import { ManagedActivitiesController } from "./transport/http/controllers/managed-activities.controller";
import { CatalogRepository } from "./persistence/catalog.repository";
import { ManagedActivitiesRepository } from "./persistence/managed-activities.repository";
import { CatalogController } from "./transport/catalog.controller";
import { LaboratorySettingsController } from "./transport/laboratory-settings.controller";

@Module({
  imports: [DatabaseModule, IdentityModule, ReservationsModule],
  controllers: [CatalogController, LaboratorySettingsController, ActivityTrainingController, ManagedActivitiesController],
  providers: [CatalogRepository, LaboratorySettingsService, ActivityTrainingService, ActivityTrainingRepository, ManagedActivitiesService, ManagedActivitiesRepository],
})
export class CatalogModule {}
