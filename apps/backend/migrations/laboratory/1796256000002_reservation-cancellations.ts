import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.addColumns("activity_rules", {
    cancellation_notice_minutes: { type: "integer", notNull: true, default: 24 * 60 },
  });
  pgm.addConstraint("activity_rules", "ck_activity_rules_cancellation_notice", {
    check: "cancellation_notice_minutes >= 0",
  });
  pgm.addColumns("reservations", {
    cancellation_type: { type: "varchar(16)" },
    cancelled_at: { type: "timestamptz" },
  });
  pgm.addConstraint("reservations", "ck_reservations_user_cancellation", {
    check: "(cancellation_type IS NULL AND cancelled_at IS NULL) OR " +
      "(status = 'cancelled_by_user' AND cancellation_type IS NOT NULL " +
      "AND cancellation_type IN ('on_time', 'late') AND cancelled_at IS NOT NULL)",
  });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropConstraint("reservations", "ck_reservations_user_cancellation");
  pgm.dropColumns("reservations", ["cancellation_type", "cancelled_at"]);
  pgm.dropConstraint("activity_rules", "ck_activity_rules_cancellation_notice");
  pgm.dropColumns("activity_rules", ["cancellation_notice_minutes"]);
}
