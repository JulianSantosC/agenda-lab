import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.addColumns("activity_rules", {
    min_booking_notice_minutes: { type: "integer", notNull: true, default: 0 },
    max_booking_notice_minutes: { type: "integer", notNull: true, default: 7 * 24 * 60 },
  });
  pgm.addConstraint("activity_rules", "ck_activity_rules_booking_notice", {
    check: "min_booking_notice_minutes >= 0 AND max_booking_notice_minutes >= 0",
  });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropConstraint("activity_rules", "ck_activity_rules_booking_notice");
  pgm.dropColumns("activity_rules", ["min_booking_notice_minutes", "max_booking_notice_minutes"]);
}
