import type { MigrationBuilder } from "node-pg-migrate";

export function up(pgm: MigrationBuilder): void {
  pgm.alterColumn("laboratories", "daily_reservation_limit", { default: 2 });
}

export function down(pgm: MigrationBuilder): void {
  pgm.alterColumn("laboratories", "daily_reservation_limit", { default: null });
}
