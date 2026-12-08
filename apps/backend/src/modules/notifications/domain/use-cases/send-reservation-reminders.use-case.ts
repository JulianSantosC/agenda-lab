import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../../../../infrastructure/database/database.service";
import { EmailOutboxRepository } from "../../persistence/email-outbox.repository";
import { EnqueueReservationEmailUseCase } from "./enqueue-reservation-email.use-case";

// HU-33: the reminder goes out 48 hours before the reservation.
export const REMINDER_LEAD_HOURS = 48;
// Same default notice the reservations module applies when a reservation has no stored deadline.
const DEFAULT_CANCELLATION_NOTICE_HOURS = 24;

// HU-33: queues a reminder for every confirmed reservation that enters the 48-hour window.
// A reservation created inside the window is picked up by the next run, so its reminder goes out
// right away, but only while its cancellation deadline is still open. Run it periodically.
@Injectable()
export class SendReservationRemindersUseCase {
  constructor(
    private readonly outbox: EmailOutboxRepository,
    private readonly enqueue: EnqueueReservationEmailUseCase,
    private readonly database: DatabaseService,
  ) {}

  // Returns how many reminders were queued.
  async execute(limit = 100): Promise<number> {
    let queued = 0;
    let firstError: unknown;
    for (const schema of await this.outbox.listLaboratorySchemas()) {
      try {
        queued += await this.queueSchema(schema, limit);
      } catch (error) {
        firstError ??= error;
      }
    }
    if (firstError) throw firstError;
    return queued;
  }

  // One transaction per laboratory: the candidate rows stay locked until their reminders are queued,
  // so a concurrent cancellation either commits first (and the reservation is skipped) or waits.
  private queueSchema(schema: string, limit: number): Promise<number> {
    return this.database.db.transaction().execute(async (transaction) => {
      let queued = 0;
      const due = await this.outbox.findReservationsDueForReminder(
        transaction, schema, REMINDER_LEAD_HOURS, DEFAULT_CANCELLATION_NOTICE_HOURS, limit,
      );
      for (const reservationId of due) {
        if (await this.enqueue.execute(transaction, { schema, reservationId, event: "reminder" })) queued += 1;
      }
      return queued;
    });
  }
}