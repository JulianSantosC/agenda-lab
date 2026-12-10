import { Module } from "@nestjs/common";
import { IdentityModule } from "./identity/identity.module";
import { PrivacyModule } from "./privacy/privacy.module";
import { CatalogModule } from "./catalog/catalog.module";
import { ScheduleManagementModule } from "./scheduling/schedule-management.module";
import { SchedulingModule } from "./scheduling/scheduling.module";
import { ReservationsModule } from "./reservations/reservations.module";
import { ReviewsModule } from "./reviews/reviews.module";
import { WaitlistsModule } from "./waitlists/waitlists.module";
import { AttendanceModule } from "./attendance/attendance.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { ReportsModule } from "./reports/reports.module";
import { AuditModule } from "./audit/audit.module";
import { BlocksModule } from "./blocks/blocks.module";

@Module({
  imports: [
    IdentityModule,
    PrivacyModule,
    CatalogModule,
    SchedulingModule,
    ScheduleManagementModule,
    ReservationsModule,
    ReviewsModule,
    BlocksModule,
    WaitlistsModule,
    AttendanceModule,
    NotificationsModule,
    ReportsModule,
    AuditModule,
  ],
})
export class BusinessModule {}
