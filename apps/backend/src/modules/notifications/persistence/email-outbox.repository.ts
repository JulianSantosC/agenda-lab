import { Injectable } from "@nestjs/common";
import { sql, type QueryExecutorProvider } from "kysely";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import type { ReservationEmailEvent, ReservationEmailPayload } from "../domain/reservation-email";

const SCHEMA_PATTERN = /^[a-z][a-z0-9_]{0,62}$/;
const LOCK_SECONDS = 120;

export function assertLaboratorySchema(schema: string): string {
  if (!SCHEMA_PATTERN.test(schema) || schema === "public" || schema.startsWith("pg_")) {
    throw new Error("Invalid laboratory schema name.");
  }
  return schema;
}

const outboxTable = (schema: string) => sql.id(assertLaboratorySchema(schema), "email_outbox");

export interface ReservationSnapshot {
  status: string;
  isGroup: boolean;
  userId: string;
  revision: number;
  reference: string | null;
  laboratoryId: string;
  attendees: number | null;
  cancellationDeadline: Date | null;
  rescheduleDeadline: Date | null;
  recipientEmail: string;
  recipientName: string;
  recipientActive: boolean;
  activityName: string;
  laboratoryCode: string;
  laboratoryName: string;
  laboratoryLocation: string;
  startsAt: Date;
  endsAt: Date;
}

export interface ClaimedEmail {
  id: string;
  event: ReservationEmailEvent;
  payload: ReservationEmailPayload;
  attempts: number;
}

@Injectable()
export class EmailOutboxRepository {
  constructor(private readonly database: DatabaseService) {}

  // Runs inside the caller's transaction so the snapshot matches the state being committed.
  // Slot date and time are stored without a time zone and always mean Colombia time.
  async loadReservationSnapshot(
    executor: QueryExecutorProvider,
    schema: string,
    reservationId: string,
  ): Promise<ReservationSnapshot | undefined> {
    const reservations = sql.id(assertLaboratorySchema(schema), "reservations");
    const timeSlots = sql.id(schema, "time_slots");
    const activityRules = sql.id(schema, "activity_rules");
    const activities = sql.id(schema, "activities");

    const { rows } = await sql<{
      status: string;
      is_group: boolean;
      user_id: string;
      revision: number;
      reference: string | null;
      laboratoryId: string;
      attendees: number | null;
      cancellation_deadline: Date | null;
      reschedule_deadline: Date | null;
      email: string;
      full_name: string;
      is_active: boolean;
      activity_name: string;
      laboratory_code: string;
      laboratory_name: string;
      laboratory_location: string;
      starts_at: Date;
      ends_at: Date;
    }>`
      select r.status,
             r.type = 'teaching_practice' as is_group,
             r.user_id::text as user_id,
             r.revision, r.reference, l.id::text as "laboratoryId",
             r.registered_attendees as attendees,
             r.cancellation_deadline,
             r.reschedule_deadline,
             u.email,
             u.full_name,
             u.is_active,
             a.name as activity_name,
             l.code as laboratory_code,
             l.name as laboratory_name,
             l.location as laboratory_location,
             ((ts."date" + ts.start_time) at time zone 'America/Bogota') as starts_at,
             ((ts."date" + ts.end_time) at time zone 'America/Bogota') as ends_at
      from ${reservations} r
      join public.users u on u.id = r.user_id
      join ${timeSlots} ts on ts.id = r.time_slot_id
      join ${activityRules} ar on ar.id = ts.activity_rule_id
      join ${activities} a on a.id = ar.activity_id
      join public.laboratories l on l.schema_name = ${schema}
      where r.id = ${reservationId}
    `.execute(executor);

    const row = rows[0];
    if (!row) return undefined;
    return {
      status: row.status,
      isGroup: row.is_group,
      userId: row.user_id,
      revision: row.revision,
      reference: row.reference,
      laboratoryId: row.laboratoryId,
      attendees: row.attendees,
      cancellationDeadline: row.cancellation_deadline,
      rescheduleDeadline: row.reschedule_deadline,
      recipientEmail: row.email,
      recipientName: row.full_name,
      recipientActive: row.is_active,
      activityName: row.activity_name,
      laboratoryCode: row.laboratory_code,
      laboratoryName: row.laboratory_name,
      laboratoryLocation: row.laboratory_location,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
    };
  }

  // Returns false when the dedupe key already exists (retry of the same transition).
  async enqueue(
    executor: QueryExecutorProvider,
    schema: string,
    input: { dedupeKey: string; event: ReservationEmailEvent; reservationId: string; payload: ReservationEmailPayload },
  ): Promise<boolean> {
    const { rows } = await sql<{ id: string }>`
      insert into ${outboxTable(schema)} (dedupe_key, event, reservation_id, payload)
      values (${input.dedupeKey}, ${input.event}, ${input.reservationId}, ${JSON.stringify(input.payload)}::jsonb)
      on conflict (dedupe_key) do nothing
      returning id::text as id
    `.execute(executor);
    return rows.length > 0;
  }

  // HU-33: ids of the confirmed reservations that start within the reminder window, whose cancellation
  // deadline is still open and that have no reminder queued for their current revision. A rescheduling
  // changes the revision, so it earns a new reminder. Rows are locked and skipped if another transaction holds them.
  async findReservationsDueForReminder(
    executor: QueryExecutorProvider,
    schema: string,
    leadHours: number,
    defaultNoticeHours: number,
    limit: number,
  ): Promise<string[]> {
    const reservations = sql.id(assertLaboratorySchema(schema), "reservations");
    const timeSlots = sql.id(schema, "time_slots");
    const { rows } = await sql<{ id: string }>`
      select r.id::text as id
      from ${reservations} r
      join ${timeSlots} ts on ts.id = r.time_slot_id
      join public.users u on u.id = r.user_id and u.is_active
      cross join lateral (select (ts."date" + ts.start_time) at time zone 'America/Bogota' as starts_at) slot
      where r.status = 'confirmed'
        and slot.starts_at > now()
        and slot.starts_at <= now() + make_interval(hours => ${leadHours}::integer)
        and now() <= coalesce(r.cancellation_deadline, slot.starts_at - make_interval(hours => ${defaultNoticeHours}::integer))
        and not exists (
          select 1 from ${outboxTable(schema)} o
          where o.dedupe_key = 'reservation:' || r.id || ':reminder' || case when r.revision > 0 then ':' || r.revision else '' end
        )
      order by slot.starts_at, r.id
      limit ${limit}
      for update of r skip locked
    `.execute(executor);
    return rows.map((row) => row.id);
  }

  async listLaboratorySchemas(): Promise<string[]> {
    const { rows } = await sql<{ schema_name: string }>`
      select schema_name from public.laboratories order by id
    `.execute(this.database.db);
    return rows.map((row) => row.schema_name);
  }

  // Claims due rows (or rows whose previous worker died) without holding a transaction open
  // while the email is being sent. SKIP LOCKED lets several workers run side by side.
  async claim(schema: string, limit: number): Promise<ClaimedEmail[]> {
    const table = outboxTable(schema);
    const { rows } = await sql<{ id: string; event: ReservationEmailEvent; payload: ReservationEmailPayload; attempts: number }>`
      update ${table} o
      set status = 'sending',
          attempts = o.attempts + 1,
          locked_until = now() + make_interval(secs => ${LOCK_SECONDS}::double precision)
      where o.id in (
        select id from ${table}
        where (status = 'pending' and next_attempt_at <= now())
           or (status = 'sending' and locked_until < now())
        order by (event = 'reminder'), next_attempt_at, id
        limit ${limit}
        for update skip locked
      )
      returning o.id::text as id, o.event, o.payload, o.attempts
    `.execute(this.database.db);
    return rows;
  }

  async markSent(schema: string, id: string): Promise<void> {
    await sql`
      update ${outboxTable(schema)}
      set status = 'sent', sent_at = now(), locked_until = null, last_error = null
      where id = ${id}
    `.execute(this.database.db);
  }

  async markFailed(
    schema: string,
    id: string,
    input: { error: string; final: boolean; retryInSeconds: number },
  ): Promise<void> {
    await sql`
      update ${outboxTable(schema)}
      set status = ${input.final ? "failed" : "pending"},
          next_attempt_at = now() + make_interval(secs => ${input.retryInSeconds}::double precision),
          locked_until = null,
          last_error = ${input.error}
      where id = ${id}
    `.execute(this.database.db);
  }
}
