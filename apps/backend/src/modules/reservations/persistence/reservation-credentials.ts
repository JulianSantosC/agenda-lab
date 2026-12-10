import { createHash, createHmac, randomBytes } from "node:crypto";
import { sql } from "kysely";
import { laboratoryTimeZone } from "../../scheduling/persistence/availability.repository";
import type { ReservationTransaction } from "./reservation.repository";

const testKey = randomBytes(32);

function signingKey() {
  const value = process.env.RESERVATION_QR_SIGNING_KEY;
  if (value && /^[0-9a-f]{64}$/i.test(value)) return Buffer.from(value, "hex");
  if (!value && process.env.NODE_ENV === "test") return testKey;
  throw new Error("Set RESERVATION_QR_SIGNING_KEY to a 32-byte hexadecimal key.");
}

function fingerprint(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function issueReservationCredential(transaction: ReservationTransaction, schema: string, id: string, revision: number) {
  const token = createHmac("sha256", signingKey()).update(JSON.stringify(["agendalab-entry-v1", schema, id, revision])).digest("base64url");
  const hash = fingerprint(token);
  await sql`update ${sql.table(`${schema}.reservations`)} set qr_code_hash = ${hash}
    where id = ${id} and revision = ${revision} and status = 'confirmed' and qr_code_hash is distinct from ${hash}`
    .execute(transaction);
  await sql`insert into public.reservation_entry_credentials (fingerprint, laboratory_id, reservation_id, revision)
    select ${hash}, id, ${id}::bigint, ${revision}::integer from public.laboratories where schema_name = ${schema}
    on conflict (fingerprint) do nothing`.execute(transaction);
  return token;
}

export async function readEntryCredential(transaction: ReservationTransaction, token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return undefined;
  const { rows: [credential] } = await sql<{ laboratoryId: string; reservationId: string; revision: number }>`
    select laboratory_id::text as "laboratoryId", reservation_id::text as "reservationId", revision
    from public.reservation_entry_credentials where fingerprint = ${fingerprint(token)}`.execute(transaction);
  return credential;
}

export async function findEntryReservation(transaction: ReservationTransaction, schema: string, token: string, now: Date) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return undefined;
  const { rows: [reservation] } = await sql<{ id: string; revision: number }>`
    select reservation.id::text, reservation.revision
    from ${sql.table(`${schema}.reservations`)} reservation
    join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
    where reservation.qr_code_hash = ${fingerprint(token)} and reservation.status = 'confirmed'
      and (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} <= ${now}
      and (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} > ${now}
  `.execute(transaction);
  return reservation;
}
