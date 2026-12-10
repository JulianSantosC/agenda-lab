import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.addColumns("activity_rules", { max_uses_per_slot: { type: "smallint" } });
  pgm.addColumns("reservations", {
    booking_rule_id: { type: "bigint", references: "activity_rules", onDelete: "RESTRICT" },
  });
  pgm.addConstraint("activity_rules", "ck_activity_rules_max_uses_per_slot", {
    check: "max_uses_per_slot >= 1",
  });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropColumns("reservations", "booking_rule_id");
  pgm.dropColumns("activity_rules", "max_uses_per_slot");
}
