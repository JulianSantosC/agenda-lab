import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { DeliverEmailOutboxUseCase } from "./domain/use-cases/deliver-email-outbox.use-case";
import { EnqueueReservationEmailUseCase } from "./domain/use-cases/enqueue-reservation-email.use-case";
import { MailSender } from "./domain/ports/mail-sender.port";
import { SmtpMailSender } from "./infrastructure/smtp/smtp-mail-sender";
import { EmailOutboxRepository } from "./persistence/email-outbox.repository";
import { IdentityModule } from "../identity/identity.module";
import { NotificationController } from "./notification.controller";
import { NotificationRepository } from "./persistence/notification.repository";

@Module({
  imports: [DatabaseModule, IdentityModule],
  controllers: [NotificationController],
  providers: [
    EmailOutboxRepository,
    NotificationRepository,
    EnqueueReservationEmailUseCase,
    DeliverEmailOutboxUseCase,
    { provide: MailSender, useClass: SmtpMailSender },
  ],
  // Reservation use cases enqueue emails; only the worker delivers them.
  exports: [EnqueueReservationEmailUseCase, DeliverEmailOutboxUseCase],
})
export class NotificationsModule {}
