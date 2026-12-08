import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { IdentityModule } from "../identity/identity.module";
import { ReservationsModule } from "../reservations/reservations.module";
import { LaboratorySettingsService } from "./domain/laboratory-settings.service";
import { CatalogRepository } from "./persistence/catalog.repository";
import { CatalogController } from "./transport/catalog.controller";
import { LaboratorySettingsController } from "./transport/laboratory-settings.controller";

@Module({
  imports: [DatabaseModule, IdentityModule, ReservationsModule],
  controllers: [CatalogController, LaboratorySettingsController],
  providers: [CatalogRepository, LaboratorySettingsService],
})
export class CatalogModule {}
