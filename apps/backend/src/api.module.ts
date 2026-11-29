import { Module } from "@nestjs/common";
import { DatabaseModule } from "./infrastructure/database/database.module";
import { BusinessModule } from "./modules/business.module";
import { HealthController } from "./health/transport/health.controller";

@Module({
  imports: [BusinessModule, DatabaseModule],
  controllers: [HealthController],
})
export class ApiModule {}
