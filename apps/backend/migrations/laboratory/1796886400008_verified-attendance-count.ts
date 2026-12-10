import type { MigrationBuilder } from "node-pg-migrate";

const constraint = "ck_reservations_actual_vs_registered";
const previousCheck = "actual_attendees IS NULL OR registered_attendees IS NULL OR actual_attendees <= registered_attendees";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.dropConstraint("reservations", constraint);
  pgm.addConstraint("reservations", constraint, {
    check: `${previousCheck} OR (attendance_places IS NOT NULL AND cardinality(attendance_places) = actual_attendees)`,
  });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropConstraint("reservations", constraint);
  // Keep historical counts collected while verified check-in was enabled.
  pgm.sql(`ALTER TABLE reservations ADD CONSTRAINT ${constraint} CHECK (${previousCheck}) NOT VALID`);
}
