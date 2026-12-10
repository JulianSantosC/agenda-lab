import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.addColumns("activities", { cancelled_at: { type: "timestamptz" } });
  pgm.addConstraint("activities", "ck_activities_cancelled_inactive", { check: "cancelled_at is null or not is_active" });
  pgm.dropConstraint("activities", "activities_name_key");
  pgm.dropConstraint("activities", "activities_training_for_activity_id_key");
  pgm.createIndex("activities", "name", { unique: true, where: "cancelled_at is null" });
  pgm.createIndex("activities", "training_for_activity_id", { unique: true, where: "cancelled_at is null" });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropIndex("activities", "training_for_activity_id");
  pgm.dropIndex("activities", "name");
  pgm.addConstraint("activities", "activities_name_key", { unique: "name" });
  pgm.addConstraint("activities", "activities_training_for_activity_id_key", { unique: "training_for_activity_id" });
  pgm.dropConstraint("activities", "ck_activities_cancelled_inactive");
  pgm.dropColumns("activities", "cancelled_at");
}
