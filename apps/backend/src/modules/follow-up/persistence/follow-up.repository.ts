import { Injectable } from "@nestjs/common";
import { laboratoryAdministrators } from "../../identity/persistence/laboratory-admin-scope";
import { sql } from "kysely";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import type { ReservationTransaction } from "../../reservations/persistence/reservation.repository";
import { approvalHoldActive } from "../../scheduling/persistence/booking-times";

export const infractionTypes = ["late_cancellation", "late_reschedule", "no_show"] as const;
type InfractionType = (typeof infractionTypes)[number];

export interface FollowUpNote {
  id: string;
  createdAt: Date;
  remainingReviews: number;
  origins: { type: InfractionType; reservationId: string; reservationReference: string | null; occurredAt: string }[];
}

interface LaboratoryScope {
  id: string;
  name: string;
  schema: string;
  administratorIds: string[];
}

@Injectable()
export class FollowUpRepository {
  constructor(private readonly database: DatabaseService) {}

  transaction<T>(work: (transaction: ReservationTransaction) => Promise<T>) {
    return this.database.db.transaction().setIsolationLevel("repeatable read").execute(work);
  }

  async laboratories(transaction: ReservationTransaction, id: string | null = null) {
    return (await sql<LaboratoryScope>`
      select id::text, name, schema_name as schema, ${laboratoryAdministrators("laboratories")} as "administratorIds"
      from public.laboratories where (${id}::bigint is null or id = ${id}) order by id
    `.execute(transaction)).rows;
  }

  async read(transaction: ReservationTransaction, schema: string, userId: string, noteId: string | null = null) {
    const { rows: [note] } = await sql<FollowUpNote>`
      select note.id::text, note.created_at as "createdAt", note.remaining_requests as "remainingReviews",
        coalesce((
          select json_agg(json_build_object('type', infraction.type, 'reservationId', infraction.reservation_id::text,
            'reservationReference', reservation.reference,
            'occurredAt', infraction.created_at) order by infraction.created_at, infraction.id)
          from ${sql.table(`${schema}.follow_up_note_infractions`)} origin
          join ${sql.table(`${schema}.infractions`)} infraction on infraction.id = origin.infraction_id
          join ${sql.table(`${schema}.reservations`)} reservation on reservation.id = infraction.reservation_id
          where origin.note_id = note.id
        ), '[]'::json) as origins
      from ${sql.table(`${schema}.follow_up_notes`)} note
      where note.user_id = ${userId} and (${noteId}::bigint is null or note.id = ${noteId})
      order by (note.remaining_requests > 0) desc,
        case when note.remaining_requests > 0 then note.id end,
        note.created_at desc, note.id desc
      limit 1
    `.execute(transaction);
    return note ?? null;
  }

  async activate(transaction: ReservationTransaction, schema: string, userId: string, now: Date, actorId: string) {
    await sql`select ${sql.id(schema, "activate_follow_up_note")}(${userId}::bigint, ${now}::timestamptz, ${actorId}::bigint)`
      .execute(transaction);
  }

  async availableNote(transaction: ReservationTransaction, schema: string, userId: string, now: Date) {
    const { rows: [note] } = await sql<{ id: string; available: boolean }>`
      select note.id::text, note.remaining_requests > (
        select count(*) from ${sql.table(`${schema}.follow_up_reservations`)} assigned
        join ${sql.table(`${schema}.reservations`)} reservation on reservation.id = assigned.reservation_id
        join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
        where assigned.note_id = note.id and assigned.decided_request_id is null and ${approvalHoldActive(schema, now)}
      ) as available
      from ${sql.table(`${schema}.follow_up_notes`)} note
      where note.user_id = ${userId} and note.remaining_requests > 0
      order by note.id limit 1
    `.execute(transaction);
    return note?.available ? note.id : null;
  }

  async hasPendingAssignment(transaction: ReservationTransaction, schema: string, reservationId: string) {
    const { rows: [row] } = await sql<{ pending: boolean }>`
      select exists (select 1 from ${sql.table(`${schema}.follow_up_reservations`)} assigned
        join ${sql.table(`${schema}.follow_up_notes`)} note on note.id = assigned.note_id
        where assigned.reservation_id = ${reservationId} and assigned.decided_request_id is null
          and note.remaining_requests > 0) as pending
    `.execute(transaction);
    return row.pending;
  }

  async assign(transaction: ReservationTransaction, schema: string, noteId: string, reservationId: string, actorId: string, now: Date) {
    await sql`
      insert into ${sql.table(`${schema}.follow_up_reservations`)} (reservation_id, note_id)
      values (${reservationId}, ${noteId})
    `.execute(transaction);
    await this.audit(transaction, schema, actorId, noteId, "follow_up.assigned", now, { reservationId });
  }

  async recordDecision(transaction: ReservationTransaction, schema: string, reservationId: string, requestId: string,
    actorId: string, now: Date) {
    const { rows: [note] } = await sql<{ id: string; remainingReviews: number }>`
      with resolved as (
        update ${sql.table(`${schema}.follow_up_reservations`)}
        set decided_request_id = ${requestId}
        where reservation_id = ${reservationId} and decided_request_id is null
        returning note_id
      )
      update ${sql.table(`${schema}.follow_up_notes`)} note
      set remaining_requests = remaining_requests - 1
      from resolved where note.id = resolved.note_id
      returning note.id::text, note.remaining_requests as "remainingReviews"
    `.execute(transaction);
    if (note) await this.audit(transaction, schema, actorId, note.id, "follow_up.reviewed", now,
      { reservationId, requestId, remainingReviews: note.remainingReviews });
    return note;
  }

  async audit(transaction: ReservationTransaction, schema: string, actorId: string, noteId: string | null,
    action: string, now: Date, scope: object) {
    await sql`
      insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result, detail, created_at)
      values (${actorId}, ${action}, 'follow_up_note', ${noteId}, 'success', ${JSON.stringify(scope)}::jsonb, ${now})
    `.execute(transaction);
  }
}
