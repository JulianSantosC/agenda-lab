import { Injectable, Logger, OnApplicationShutdown } from "@nestjs/common";
import { Kysely, PostgresDialect, sql } from "kysely";
import { Pool } from "pg";
import { readPort } from "../../configuracion";

@Injectable()
export class BaseDeDatos implements OnApplicationShutdown {
  private readonly logger = new Logger(BaseDeDatos.name);
  readonly db: Kysely<Record<never, never>>;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    const password = process.env.POSTGRES_PASSWORD;
    if (!connectionString && !password) {
      throw new Error("Define POSTGRES_PASSWORD o DATABASE_URL en el entorno.");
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
      connectionTimeoutMillis: 2000,
      statement_timeout: 2000,
      query_timeout: 2500,
    });
    pool.on("error", () => this.logger.warn("Se perdió una conexión inactiva con PostgreSQL."));
    this.db = new Kysely({ dialect: new PostgresDialect({ pool }) });
  }

  async comprobarConexion(): Promise<void> {
    await sql`select 1`.execute(this.db);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.db.destroy();
  }
}
