import type { MigrationBuilder } from "node-pg-migrate";

export function up(pgm: MigrationBuilder): void {
  pgm.sql("alter table activities drop constraint if exists activities_name_key");
  pgm.sql("create unique index if not exists activities_name_unique_index on activities (name) where cancelled_at is null");
}

export const down = false;
