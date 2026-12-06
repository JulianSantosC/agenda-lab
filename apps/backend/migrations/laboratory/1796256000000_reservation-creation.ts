import type { MigrationBuilder } from "node-pg-migrate";

const legacyStatuses = "'pending_training_approval', 'pending_spot_availability', 'cancelled_by_user', 'cancelled_by_lab', 'rejected', 'confirmed', 'in_progress', 'no_show', 'completed'";

export function up(pgm: MigrationBuilder): void {
  pgm.addColumns("reservations", {
    reference: { type: "text", unique: true },
    operation_id: { type: "uuid" },
    operation_payload: { type: "text" },
    confirmed_at: { type: "timestamptz" },
    approval_expires_at: { type: "timestamptz" },
  });
  pgm.createIndex("reservations", ["user_id", "operation_id"], { unique: true });
  pgm.createIndex("reservations", "approval_expires_at", { where: "status = 'pending_approval'" });
  pgm.dropConstraint("reservations", "ck_reservations_status");
  pgm.addConstraint("reservations", "ck_reservations_status", {
    check: `status IN (${legacyStatuses}, 'pending_approval', 'expired')`,
  });
  pgm.addConstraint("reservations", "ck_reservations_creation", {
    check: `(operation_id IS NULL OR (operation_payload IS NOT NULL AND reference IS NOT NULL AND registered_attendees IS NOT NULL))
      AND (status <> 'pending_approval' OR approval_expires_at IS NOT NULL)`,
  });
}

export function down(pgm: MigrationBuilder): void {
  pgm.sql("UPDATE reservations SET status = 'pending_training_approval' WHERE status = 'pending_approval'");
  pgm.sql("UPDATE reservations SET status = 'cancelled_by_lab' WHERE status = 'expired'");
  pgm.dropConstraint("reservations", "ck_reservations_creation");
  pgm.dropConstraint("reservations", "ck_reservations_status");
  pgm.addConstraint("reservations", "ck_reservations_status", { check: `status IN (${legacyStatuses})` });
  pgm.dropColumns("reservations", ["reference", "operation_id", "operation_payload", "confirmed_at", "approval_expires_at"]);
}
