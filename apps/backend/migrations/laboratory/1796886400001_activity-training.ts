import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.addColumns("activities", {
    training_for_activity_id: { type: "bigint", unique: true, references: "activities", onDelete: "RESTRICT" },
  });
  pgm.addConstraint("activities", "ck_activities_training_parent", {
    check: "training_for_activity_id is null or (type = 'training' and training_for_activity_id <> id)",
  });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropColumns("activities", "training_for_activity_id");
}
