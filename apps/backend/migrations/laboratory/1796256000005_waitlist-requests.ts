import type { MigrationBuilder } from "node-pg-migrate";

export function up(pgm: MigrationBuilder): void {
  pgm.alterColumn("waitlist_entries", "reservation_id", { notNull: false });
  pgm.addColumns("waitlist_entries", {
    time_slot_id: { type: "bigint", references: "time_slots", onDelete: "RESTRICT" },
    attendees: { type: "smallint", check: "attendees > 0" },
    operation_id: { type: "uuid" },
  });
  pgm.addConstraint("waitlist_entries", "ck_waitlist_entries_request", {
    check: "(reservation_id IS NOT NULL OR operation_id IS NOT NULL) AND (operation_id IS NULL OR (time_slot_id IS NOT NULL AND attendees IS NOT NULL))",
  });
  pgm.createIndex("waitlist_entries", ["student_id", "operation_id"], { unique: true });
  pgm.createIndex("waitlist_entries", ["student_id", "time_slot_id"], {
    unique: true, where: "operation_id IS NOT NULL AND status IN ('waiting', 'notified')",
  });
  pgm.createIndex("waitlist_entries", ["time_slot_id", "type", "created_at", "id"]);
}

export function down(pgm: MigrationBuilder): void {
  // Setting NOT NULL prevents a rollback from silently discarding standalone requests.
  pgm.alterColumn("waitlist_entries", "reservation_id", { notNull: true });
  pgm.dropConstraint("waitlist_entries", "ck_waitlist_entries_request");
  pgm.dropColumns("waitlist_entries", ["time_slot_id", "attendees", "operation_id"]);
}
