import type { MigrationBuilder } from "node-pg-migrate";

export function up(pgm: MigrationBuilder): void {
  pgm.createTable("practice_decisions", {
    reservation_id: { type: "bigint", primaryKey: true, references: "reservations", onDelete: "RESTRICT" },
    result: { type: "text", notNull: true },
    reason: { type: "text", notNull: true },
    decided_by: { type: "bigint", notNull: true, references: { schema: "public", name: "users" }, onDelete: "RESTRICT" },
    decided_at: { type: "timestamptz", notNull: true },
    actual_attendees: { type: "smallint", notNull: true },
    minimum_attendees: { type: "smallint", notNull: true },
  });
  pgm.addConstraint("practice_decisions", "ck_practice_decisions_result", {
    check: "result in ('proceed', 'do_not_proceed')",
  });
  pgm.addConstraint("practice_decisions", "ck_practice_decisions_reason", {
    check: "length(trim(reason)) between 1 and 500",
  });
  pgm.addConstraint("practice_decisions", "ck_practice_decisions_attendance", {
    check: "actual_attendees >= 0 and actual_attendees < minimum_attendees",
  });
}

export function down(pgm: MigrationBuilder): void {
  pgm.dropTable("practice_decisions");
}
