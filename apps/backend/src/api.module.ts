import { Module } from "@nestjs/common";
import { DatabaseModule } from "./infrastructure/database/database.module";
import { BusinessModule } from "./modules/business.module";
import { HealthController } from "./health/transport/health.controller";
import { LaboratoryModule } from './modules/laboratory/laboratory.module';

@Module({
  imports: [BusinessModule, DatabaseModule, LaboratoryModule],
  controllers: [HealthController],
})
export class ApiModule {}
