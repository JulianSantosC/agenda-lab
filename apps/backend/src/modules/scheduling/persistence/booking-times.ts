import { sql } from "kysely";

export const laboratoryTimeZone = "America/Bogota";

export function approvalDeadline(schema: string) {
  return sql`least((slot.date + slot.start_time) at time zone ${laboratoryTimeZone},
    coalesce(reservation.approval_expires_at, coalesce((
      select min(request.created_at) from ${sql.table(`${schema}.requests`)} request
      where request.reservation_id = reservation.id and request.reservation_revision = reservation.revision
        and request.type in ('admin_approval', 'instructor_endorsement')
    ), reservation.created_at) + interval '24 hours'))`;
}

export function approvalHoldActive(schema: string, asOf: Date) {
  return sql`reservation.status in ('pending_approval', 'pending_training_approval')
    and ${asOf} < ${approvalDeadline(schema)}`;
}
