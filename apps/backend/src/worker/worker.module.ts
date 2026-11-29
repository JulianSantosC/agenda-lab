import { Module } from "@nestjs/common";
import { DatabaseModule } from "../infrastructure/database/database.module";
import { BusinessModule } from "../modules/business.module";
import { WorkerService } from "./worker.service";

@Module({ imports: [BusinessModule, DatabaseModule], providers: [WorkerService] })
export class WorkerModule {}
