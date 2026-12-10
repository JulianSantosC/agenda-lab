import type { MigrationBuilder } from "node-pg-migrate";

export function up(pgm: MigrationBuilder): void {
  pgm.addColumns("requests", {
    decided_at: { type: "timestamptz" },
    decided_by: { type: "bigint", references: { schema: "public", name: "users" }, onDelete: "RESTRICT" },
  });
  pgm.dropConstraint("requests", "ck_requests_status");
  pgm.addConstraint("requests", "ck_requests_status", {
    check: "status IN ('approved', 'on_hold', 'completed', 'rejected')",
  });
  pgm.dropConstraint("email_outbox", "ck_email_outbox_event");
  pgm.addConstraint("email_outbox", "ck_email_outbox_event", {
    check: "event IN ('confirmed', 'cancelled_by_user', 'cancelled_by_lab', 'admin_approved', 'rejected', 'expired')",
  });
}

export function down(pgm: MigrationBuilder): void {
  pgm.dropConstraint("email_outbox", "ck_email_outbox_event");
  pgm.addConstraint("email_outbox", "ck_email_outbox_event", {
    check: "event IN ('confirmed', 'cancelled_by_user', 'cancelled_by_lab')",
  });
  pgm.dropConstraint("requests", "ck_requests_status");
  pgm.addConstraint("requests", "ck_requests_status", {
    check: "status IN ('approved', 'on_hold', 'completed')",
  });
  pgm.dropColumns("requests", ["decided_at", "decided_by"]);
}
