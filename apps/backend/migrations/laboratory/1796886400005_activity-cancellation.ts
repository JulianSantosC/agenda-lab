import type { MigrationBuilder } from "node-pg-migrate";

export function up(pgm: MigrationBuilder): void {
  pgm.addColumn("activities", { cancelled_at: { type: "timestamptz" } });
  pgm.addConstraint("activities", "ck_cancelled_activity_inactive", { check: "cancelled_at is null or not is_active" });
  pgm.dropConstraint("activities", "activities_training_for_activity_id_key");
  pgm.createIndex("activities", "training_for_activity_id", {
    name: "uq_current_training_per_activity", unique: true, where: "cancelled_at is null",
  });
}

export const down = false;
