import { Injectable } from "@nestjs/common";
import { EmailOutboxRepository } from "../../persistence/email-outbox.repository";
import { MailSender } from "../ports/mail-sender.port";
import { renderReservationEmail } from "../reservation-email-renderer";

export const MAX_DELIVERY_ATTEMPTS = 5;
const RETRY_DELAYS_SECONDS = [30, 120, 600, 3600];

export function retryDelaySeconds(attempts: number): number {
  return RETRY_DELAYS_SECONDS[Math.min(Math.max(attempts, 1), RETRY_DELAYS_SECONDS.length) - 1];
}

function describeError(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 500);
}

// Delivery is at-least-once: if the process dies after sending but before markSent,
// the row is reclaimed after its lock expires and the email can be sent twice.
@Injectable()
export class DeliverEmailOutboxUseCase {
  constructor(
    private readonly outbox: EmailOutboxRepository,
    private readonly sender: MailSender,
  ) {}

  async execute(limit = 20): Promise<void> {
    let firstError: unknown;
    for (const schema of await this.outbox.listLaboratorySchemas()) {
      try {
        await this.deliverSchema(schema, limit);
      } catch (error) {
        firstError ??= error;
      }
    }
    if (firstError) throw firstError;
  }

  private async deliverSchema(schema: string, limit: number): Promise<void> {
    for (const email of await this.outbox.claim(schema, limit)) {
      try {
        const rendered = renderReservationEmail(email.payload, {
          organizerEmail: this.sender.fromAddress(),
          now: new Date(),
        });
        await this.sender.send({
          to: { address: email.payload.recipient.email, name: email.payload.recipient.fullName },
          subject: rendered.subject,
          text: rendered.text,
          html: rendered.html,
          calendar: rendered.calendar,
        });
      } catch (error) {
        await this.outbox.markFailed(schema, email.id, {
          error: describeError(error),
          final: email.attempts >= MAX_DELIVERY_ATTEMPTS,
          retryInSeconds: retryDelaySeconds(email.attempts),
        });
        continue;
      }
      await this.outbox.markSent(schema, email.id);
    }
  }
}