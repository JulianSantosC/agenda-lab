import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("activity_schedules", {
    activity_id: { type: "bigint", primaryKey: true, references: "activities", onDelete: "RESTRICT" },
    revision: { type: "integer", notNull: true },
    weekly_blocks: { type: "jsonb", notNull: true },
    date_exceptions: { type: "jsonb", notNull: true },
  });
  pgm.addConstraint("activity_schedules", "ck_activity_schedule_format", {
    check: "revision > 0 and jsonb_typeof(weekly_blocks) = 'array' and jsonb_typeof(date_exceptions) = 'array'",
  });
  pgm.createIndex("time_slots", ["date", "activity_rule_id"]);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropIndex("time_slots", ["date", "activity_rule_id"]);
  pgm.dropTable("activity_schedules");
}
