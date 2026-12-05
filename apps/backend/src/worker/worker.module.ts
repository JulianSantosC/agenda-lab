import { Module } from "@nestjs/common";
import { DatabaseModule } from "../infrastructure/database/database.module";
import { BusinessModule } from "../modules/business.module";
import { NotificationsModule } from "../modules/notifications/notifications.module";
import { WorkerService } from "./worker.service";

@Module({ imports: [BusinessModule, DatabaseModule, NotificationsModule], providers: [WorkerService] })
export class WorkerModule {}
