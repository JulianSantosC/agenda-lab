import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { IdentityModule } from "../identity/identity.module";
import { SchedulingModule } from "../scheduling/scheduling.module";
import { ReservationsModule } from "../reservations/reservations.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { LaboratorySettingsService } from "./domain/laboratory-settings.service";
import { ManagedActivitiesService } from "./domain/services/managed-activities.service";
import { ManagedActivitiesController } from "./transport/http/controllers/managed-activities.controller";
import { CatalogRepository } from "./persistence/catalog.repository";
import { ManagedActivitiesRepository } from "./persistence/managed-activities.repository";
import { CatalogController } from "./transport/catalog.controller";
import { LaboratorySettingsController } from "./transport/laboratory-settings.controller";

@Module({
  imports: [DatabaseModule, IdentityModule, ReservationsModule, SchedulingModule, NotificationsModule],
  controllers: [CatalogController, LaboratorySettingsController, ManagedActivitiesController],
  providers: [CatalogRepository, LaboratorySettingsService, ManagedActivitiesService, ManagedActivitiesRepository],
})
export class CatalogModule {}
