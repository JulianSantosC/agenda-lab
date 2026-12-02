import { Injectable, Logger, OnApplicationShutdown } from "@nestjs/common";
import { Kysely, PostgresDialect, sql } from "kysely";
import { Pool } from "pg";
import { readPort } from "../../configuration";

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseService.name);
  readonly db: Kysely<Record<never, never>>;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    const password = process.env.POSTGRES_PASSWORD;
    if (!connectionString && !password) {
      throw new Error("Set POSTGRES_PASSWORD or DATABASE_URL in the environment.");
    }

    const connection = connectionString
      ? { connectionString }
      : {
          host: "127.0.0.1",
          port: readPort("POSTGRES_PORT", 5432),
          database: "agendalab",
          user: "agendalab",
          password,
        };

    const pool = new Pool({
      ...connection,
      connectionTimeoutMillis: 10000,
      statement_timeout: 10000,
      query_timeout: 10000,
    });
    pool.on("error", () => this.logger.warn("An idle PostgreSQL connection was lost."));
    this.db = new Kysely({ dialect: new PostgresDialect({ pool }) });
  }

  async checkConnection(): Promise<void> {
    await sql`select 1`.execute(this.db);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.db.destroy();
  }
}
