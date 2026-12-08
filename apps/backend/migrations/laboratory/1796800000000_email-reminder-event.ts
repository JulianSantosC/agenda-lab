import type { MigrationBuilder } from "node-pg-migrate";

const previousEvents = "'confirmed', 'cancelled_by_user', 'cancelled_by_lab', 'admin_approved', 'rejected', 'expired', 'rescheduled', 'instructor_approved', 'instructor_rejected'";

// HU-33: the reminder sent before a confirmed reservation is a new email event.
export function up(pgm: MigrationBuilder): void {
  pgm.dropConstraint("email_outbox", "ck_email_outbox_event");
  pgm.addConstraint("email_outbox", "ck_email_outbox_event", {
    check: `event IN (${previousEvents}, 'reminder')`,
  });
}

// Rows already queued with the new event must be removed before rolling back.
export function down(pgm: MigrationBuilder): void {
  pgm.dropConstraint("email_outbox", "ck_email_outbox_event");
  pgm.addConstraint("email_outbox", "ck_email_outbox_event", { check: `event IN (${previousEvents})` });
}