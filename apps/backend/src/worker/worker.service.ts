import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { DatabaseService } from "../infrastructure/database/database.service";
import { ReservationService } from "../modules/reservations/domain/reservation.service";

@Injectable()
export class WorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkerService.name);
  private timer?: NodeJS.Timeout;
  private connected?: boolean;

  constructor(private readonly database: DatabaseService, private readonly reservations: ReservationService) {}

  onModuleInit(): void {
    void this.tick();
    this.timer = setInterval(() => void this.tick(), 30_000);
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  private async tick() {
    await this.checkDatabaseConnection();
    if (!this.connected) return;
    try {
      await this.reservations.expirePending();
    } catch {
      this.logger.warn("Pending reservations could not be expired.");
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
