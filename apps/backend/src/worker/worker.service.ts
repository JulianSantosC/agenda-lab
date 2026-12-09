import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { DatabaseService } from "../infrastructure/database/database.service";
import { DeliverEmailOutboxUseCase } from "../modules/notifications/domain/use-cases/deliver-email-outbox.use-case";
import { SendReservationRemindersUseCase } from "../modules/notifications/domain/use-cases/send-reservation-reminders.use-case";
import { ReservationService } from "../modules/reservations/domain/reservation.service";
import { WaitlistService } from "../modules/waitlists/domain/waitlist.service";

const EMAIL_POLL_INTERVAL_MS = 5_000;

@Injectable()
export class WorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkerService.name);
  private timer?: NodeJS.Timeout;
  private connected?: boolean;
  private emailTimer?: NodeJS.Timeout;
  private waitlistTimer?: NodeJS.Timeout;
  private deliveringEmails = false;
  private lastEmailError?: string;
  private allocatingWaitlists = false;
  private reconcileWaitlists = true;

  constructor(
    private readonly database: DatabaseService,
    private readonly deliverEmails: DeliverEmailOutboxUseCase,
    private readonly sendReminders: SendReservationRemindersUseCase,
    private readonly reservations: ReservationService,
    private readonly waitlists: WaitlistService,
  ) {}

  onModuleInit(): void {
    void this.tick();
    this.timer = setInterval(() => void this.tick(), 30_000);
    this.emailTimer = setInterval(() => void this.deliverPendingEmails(), EMAIL_POLL_INTERVAL_MS);
    void this.allocateWaitlists();
    this.waitlistTimer = setInterval(() => void this.allocateWaitlists(), 5_000);
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
    clearInterval(this.emailTimer);
    clearInterval(this.waitlistTimer);
  }

  // HU-30: emails leave the outbox within seconds (CP-26: at most 60 s).
  // The flag prevents overlapping runs when a delivery takes longer than the interval.
  private async deliverPendingEmails(): Promise<void> {
    if (this.deliveringEmails) return;
    this.deliveringEmails = true;
    try {
      await this.deliverEmails.execute();
      this.lastEmailError = undefined;
    } catch (error) {
      // Log only when the error changes, otherwise it would repeat every 5 seconds.
      const message = error instanceof Error ? error.message : String(error);
      if (message !== this.lastEmailError) {
        this.lastEmailError = message;
        this.logger.warn(`Email outbox delivery failed: ${message}`);
      }
    } finally {
      this.deliveringEmails = false;
    }
  }

  private async allocateWaitlists() {
    if (this.allocatingWaitlists) return;
    this.allocatingWaitlists = true;
    try {
      await this.reservations.expirePending();
      if (await this.waitlists.allocate(this.reconcileWaitlists)) this.reconcileWaitlists = false;
    } catch (error) {
      this.logger.warn(`Waitlist allocation failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.allocatingWaitlists = false;
    }
  }

  private async tick() {
    await this.checkDatabaseConnection();
    if (!this.connected) return;
    try {
      await this.waitlists.expire();
    } catch {
      this.logger.warn("Waiting requests could not be expired.");
    }
    try {
      await this.sendReminders.execute();
    } catch (error) {
      this.logger.warn(`Reservation reminders could not be queued: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async checkDatabaseConnection(): Promise<void> {
    let connected: boolean;
    try {
      await this.database.checkConnection();
      connected = true;
    } catch {
      connected = false;
    }

    if (this.connected === connected) return;

    this.connected = connected;
    if (connected) {
      this.logger.log("PostgreSQL connection is available.");
    } else {
      this.logger.warn("PostgreSQL is unavailable.");
    }
  }
}
