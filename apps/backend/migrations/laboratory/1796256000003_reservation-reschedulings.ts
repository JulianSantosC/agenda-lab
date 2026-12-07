import type { MigrationBuilder } from "node-pg-migrate";

const emailEvents = "'confirmed', 'cancelled_by_user', 'cancelled_by_lab', 'admin_approved', 'rejected', 'expired'";

export function up(pgm: MigrationBuilder): void {
  pgm.addColumns("activity_rules", {
    reschedule_notice_minutes: { type: "integer", notNull: true, default: 720, check: "reschedule_notice_minutes >= 0" },
  });
  pgm.addColumns("reservations", { revision: { type: "integer", notNull: true, default: 0 } });
  pgm.addColumns("requests", { reservation_revision: { type: "integer", notNull: true, default: 0 } });
  pgm.createTable("reservation_reschedulings", {
    reservation_id: { type: "bigint", notNull: true, references: "reservations", onDelete: "RESTRICT" },
    operation_id: { type: "uuid", notNull: true },
    revision: { type: "integer", notNull: true },
    actor_id: { type: "bigint", notNull: true, references: { schema: "public", name: "users" }, onDelete: "RESTRICT" },
    previous_slot_id: { type: "bigint", notNull: true, references: "time_slots", onDelete: "RESTRICT" },
    target_slot_id: { type: "bigint", notNull: true, references: "time_slots", onDelete: "RESTRICT" },
    previous_approval_expires_at: { type: "timestamptz" },
    preview_token: { type: "text", notNull: true },
    result: { type: "jsonb", notNull: true },
    created_at: { type: "timestamptz", notNull: true },
  }, { constraints: { primaryKey: ["reservation_id", "operation_id"] } });
  pgm.createIndex("reservation_reschedulings", ["reservation_id", "revision"], { unique: true });
  pgm.dropConstraint("email_outbox", "ck_email_outbox_event");
  pgm.addConstraint("email_outbox", "ck_email_outbox_event", { check: `event IN (${emailEvents}, 'rescheduled')` });
}

export function down(pgm: MigrationBuilder): void {
  pgm.dropConstraint("email_outbox", "ck_email_outbox_event");
  pgm.addConstraint("email_outbox", "ck_email_outbox_event", { check: `event IN (${emailEvents})` });
  pgm.dropTable("reservation_reschedulings");
  pgm.dropColumns("requests", ["reservation_revision"]);
  pgm.dropColumns("reservations", ["revision"]);
  pgm.dropColumns("activity_rules", ["reschedule_notice_minutes"]);
}
