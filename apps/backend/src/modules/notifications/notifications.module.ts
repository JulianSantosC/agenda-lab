import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { IdentityModule } from "../identity/identity.module";
import { DeliverEmailOutboxUseCase } from "./domain/use-cases/deliver-email-outbox.use-case";
import { EnqueueReservationEmailUseCase } from "./domain/use-cases/enqueue-reservation-email.use-case";
import { ListNotificationsUseCase } from "./domain/use-cases/list-notifications.use-case";
import { MarkNotificationReadUseCase } from "./domain/use-cases/mark-notification-read.use-case";
import { SendReservationRemindersUseCase } from "./domain/use-cases/send-reservation-reminders.use-case";
import { MailSender } from "./domain/ports/mail-sender.port";
import { SmtpMailSender } from "./infrastructure/smtp/smtp-mail-sender";
import { NotificationsRepository } from "./domain/repositories/notifications.repository";
import { EmailOutboxRepository } from "./persistence/email-outbox.repository";
import { KyselyNotificationsRepository } from "./persistence/kysely-notifications.repository";
import { NotificationController } from "./transport/notification.controller";

@Module({
  imports: [DatabaseModule, IdentityModule],
  controllers: [NotificationController],
  providers: [
    EmailOutboxRepository,
    { provide: NotificationsRepository, useClass: KyselyNotificationsRepository },
    EnqueueReservationEmailUseCase,
    DeliverEmailOutboxUseCase,
    ListNotificationsUseCase,
    MarkNotificationReadUseCase,
    SendReservationRemindersUseCase,
    { provide: MailSender, useClass: SmtpMailSender },
  ],
  // Reservation use cases enqueue emails; only the worker delivers them.
  exports: [EnqueueReservationEmailUseCase, DeliverEmailOutboxUseCase, SendReservationRemindersUseCase],
})
export class NotificationsModule {}
