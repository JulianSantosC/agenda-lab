import type { MigrationBuilder } from "node-pg-migrate";

export function up(pgm: MigrationBuilder): void {
  pgm.addColumns("reservations", { cancellation_reason: { type: "text" } });
  pgm.dropConstraint("reservations", "ck_reservations_user_cancellation");
  pgm.addConstraint("reservations", "ck_reservations_cancellation", {
    check: "(cancellation_type IS NULL AND cancelled_at IS NULL AND cancellation_reason IS NULL) OR " +
      "(status = 'cancelled_by_user' AND cancellation_type IS NOT NULL AND cancellation_type IN ('on_time', 'late') " +
      "AND cancelled_at IS NOT NULL AND cancellation_reason IS NULL) OR " +
      "(status = 'cancelled_by_lab' AND cancellation_type IS NULL AND cancelled_at IS NOT NULL " +
      "AND cancellation_reason IS NOT NULL AND length(btrim(cancellation_reason)) BETWEEN 1 AND 500)",
  });
}

export function down(pgm: MigrationBuilder): void {
  pgm.dropConstraint("reservations", "ck_reservations_cancellation");
  pgm.sql("update reservations set cancelled_at = null where status = 'cancelled_by_lab'");
  pgm.dropColumns("reservations", ["cancellation_reason"]);
  pgm.addConstraint("reservations", "ck_reservations_user_cancellation", {
    check: "(cancellation_type IS NULL AND cancelled_at IS NULL) OR " +
      "(status = 'cancelled_by_user' AND cancellation_type IS NOT NULL " +
      "AND cancellation_type IN ('on_time', 'late') AND cancelled_at IS NOT NULL)",
  });
}
