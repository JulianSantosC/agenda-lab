import type { MigrationBuilder } from "node-pg-migrate";

const previousEvents = "'confirmed', 'cancelled_by_user', 'cancelled_by_lab', 'admin_approved', 'rejected', 'expired', 'rescheduled', 'instructor_approved', 'instructor_rejected', 'reminder', 'waitlist_pending'";

export function up(pgm: MigrationBuilder): void {
  pgm.dropConstraint("email_outbox", "ck_email_outbox_event");
  pgm.addConstraint("email_outbox", "ck_email_outbox_event", { check: `event IN (${previousEvents}, 'booking_pending')` });
}

export function down(pgm: MigrationBuilder): void {
  pgm.dropConstraint("email_outbox", "ck_email_outbox_event");
  pgm.addConstraint("email_outbox", "ck_email_outbox_event", { check: `event IN (${previousEvents})` });
}
