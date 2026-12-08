import { Module } from "@nestjs/common";
import { DatabaseModule } from "../infrastructure/database/database.module";
import { BusinessModule } from "../modules/business.module";
import { NotificationsModule } from "../modules/notifications/notifications.module";
import { WorkerService } from "./worker.service";
import { ReservationsModule } from "../modules/reservations/reservations.module";
import { WaitlistsModule } from "../modules/waitlists/waitlists.module";

@Module({ imports: [BusinessModule, DatabaseModule, NotificationsModule, ReservationsModule, WaitlistsModule], providers: [WorkerService] })
export class WorkerModule {}
