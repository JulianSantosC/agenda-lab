import type { MigrationBuilder } from "node-pg-migrate";

const previousEvents = "'confirmed', 'cancelled_by_user', 'cancelled_by_lab', 'admin_approved', 'rejected', 'expired', 'rescheduled'";

// HU-51: the instructor endorsement has its own emails, so the student knows who decided.
export function up(pgm: MigrationBuilder): void {
  pgm.dropConstraint("email_outbox", "ck_email_outbox_event");
  pgm.addConstraint("email_outbox", "ck_email_outbox_event", {
    check: `event IN (${previousEvents}, 'instructor_approved', 'instructor_rejected')`,
  });
}

// Rows already queued with the new events must be removed before rolling back.
export function down(pgm: MigrationBuilder): void {
  pgm.dropConstraint("email_outbox", "ck_email_outbox_event");
  pgm.addConstraint("email_outbox", "ck_email_outbox_event", { check: `event IN (${previousEvents})` });
}