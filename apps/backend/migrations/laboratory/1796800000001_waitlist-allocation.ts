import type { MigrationBuilder } from "node-pg-migrate";

const emailEvents = "'confirmed', 'cancelled_by_user', 'cancelled_by_lab', 'admin_approved', 'rejected', 'expired', 'rescheduled', 'instructor_approved', 'instructor_rejected', 'reminder'";

export function up(pgm: MigrationBuilder): void {
  pgm.addColumns("waitlist_entries", {
    original_type: { type: "varchar(50)", check: "original_type IN ('availability', 'incomplete_minimum')" },
    assigned_time_slot_id: { type: "bigint", references: "time_slots", onDelete: "RESTRICT" },
    outcome_reason: { type: "text" },
  });
  pgm.createIndex("waitlist_entries", "reservation_id", { unique: true, where: "assigned_time_slot_id IS NOT NULL" });
  pgm.createTable("waitlist_releases", {
    time_slot_id: { type: "bigint", primaryKey: true, references: "time_slots", onDelete: "CASCADE" },
  });
  pgm.addColumns("reservations", { waitlist_group_id: { type: "uuid" } });
  pgm.createIndex("reservations", "waitlist_group_id", { where: "waitlist_group_id IS NOT NULL" });
  pgm.addColumns("practice_decisions", { waitlist_group_id: { type: "uuid", unique: true } });
  pgm.dropConstraint("email_outbox", "ck_email_outbox_event");
  pgm.addConstraint("email_outbox", "ck_email_outbox_event", { check: `event IN (${emailEvents}, 'waitlist_pending')` });
}

export function down(pgm: MigrationBuilder): void {
  // Dropping the grouping metadata with active groups would change capacity calculations.
  pgm.sql(`DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM reservations WHERE waitlist_group_id IS NOT NULL)
      OR EXISTS (SELECT 1 FROM waitlist_entries WHERE assigned_time_slot_id IS NOT NULL)
      OR EXISTS (SELECT 1 FROM email_outbox WHERE event = 'waitlist_pending') THEN
      RAISE EXCEPTION 'Waitlist allocations must be preserved before reverting this migration';
    END IF;
  END $$`);
  pgm.dropConstraint("email_outbox", "ck_email_outbox_event");
  pgm.addConstraint("email_outbox", "ck_email_outbox_event", { check: `event IN (${emailEvents})` });
  pgm.dropColumn("practice_decisions", "waitlist_group_id");
  pgm.dropColumn("reservations", "waitlist_group_id");
  pgm.dropTable("waitlist_releases");
  pgm.dropColumns("waitlist_entries", ["original_type", "assigned_time_slot_id", "outcome_reason"]);
}
