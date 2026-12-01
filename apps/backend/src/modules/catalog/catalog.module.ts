import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { IdentityModule } from "../identity/identity.module";
import { CatalogRepository } from "./persistence/catalog.repository";
import { CatalogController } from "./transport/catalog.controller";

@Module({
  imports: [DatabaseModule, IdentityModule],
  controllers: [CatalogController],
  providers: [CatalogRepository],
})
export class CatalogModule {}
