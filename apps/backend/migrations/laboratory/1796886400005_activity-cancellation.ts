import type { MigrationBuilder } from "node-pg-migrate";

export function up(pgm: MigrationBuilder): void {
  pgm.sql("alter table activities add column if not exists cancelled_at timestamptz");
  pgm.sql("alter table activities drop constraint if exists ck_activities_cancelled_inactive");
  pgm.addConstraint("activities", "ck_cancelled_activity_inactive", { check: "cancelled_at is null or not is_active" });
  pgm.sql("alter table activities drop constraint if exists activities_training_for_activity_id_key");
  pgm.createIndex("activities", "training_for_activity_id", {
    name: "uq_current_training_per_activity", unique: true, where: "cancelled_at is null",
  });
  pgm.sql("drop index if exists activities_training_for_activity_id_unique_index");
}

export const down = false;
