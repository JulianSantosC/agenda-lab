import { Injectable } from "@nestjs/common";
import { sql, type QueryExecutorProvider } from "kysely";

import type { AffectedReservation, Block } from "../domain/entities/block.entity";
import { BlocksRepository, type CreateBlock } from "../domain/repositories/blocks.repository";
import { approvalHoldActive, laboratoryTimeZone } from "../../scheduling/persistence/availability.repository";

@Injectable()
export class KyselyBlocksRepository implements BlocksRepository {
  async activityExists(executor: QueryExecutorProvider, schema: string, activityId: string) {
    const { rows } = await sql`select 1 from ${sql.table(`${schema}.activities`)} where id = ${activityId}`.execute(executor);
    return rows.length > 0;
  }

  async findActive(executor: QueryExecutorProvider, schema: string, now: Date) {
    return (await sql<Block>`
      select block.id::text as id, block.activity_id::text as "activityId", activity.name as "activityName",
        block.start_date as "startsAt", block.end_date as "endsAt", block.reason
      from ${sql.table(`${schema}.blocks`)} block
      left join ${sql.table(`${schema}.activities`)} activity on activity.id = block.activity_id
      where block.status in ('scheduled', 'in_progress') and block.end_date > ${now}
      order by block.start_date, block.id
    `.execute(executor)).rows;
  }

  async findAffectedReservations(executor: QueryExecutorProvider, schema: string,
    { activityId, startsAt, endsAt }: { activityId: string | null; startsAt: Date; endsAt: Date }, now: Date) {
    return (await sql<AffectedReservation>`
      select reservation.id::text as id, reservation.user_id::text as "ownerId", reservation.revision, reservation.status,
        reservation.reference, activity.name as "activityName", owner.full_name as "responsibleName",
        reservation.registered_attendees as attendees,
        (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} as "startsAt",
        (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} as "endsAt"
      from ${sql.table(`${schema}.reservations`)} reservation
      join ${sql.table(`${schema}.time_slots`)} slot on slot.id = reservation.time_slot_id
      join ${sql.table(`${schema}.activity_rules`)} rule on rule.id = slot.activity_rule_id
      join ${sql.table(`${schema}.activities`)} activity on activity.id = rule.activity_id
      join public.users owner on owner.id = reservation.user_id
      where (reservation.status = 'confirmed' or (${approvalHoldActive(schema, now)}))
        and (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} > ${now}
        and (slot.date + slot.start_time) at time zone ${laboratoryTimeZone} < ${endsAt}
        and (slot.date + slot.end_time) at time zone ${laboratoryTimeZone} > ${startsAt}
        and (${activityId}::bigint is null or rule.activity_id = ${activityId}::bigint)
      order by slot.date, slot.start_time, reservation.id
      for no key update of reservation
    `.execute(executor)).rows;
  }

  async create(executor: QueryExecutorProvider, block: CreateBlock) {
    const { rows: [created] } = await sql<Block>`
      insert into ${sql.table(`${block.schema}.blocks`)} (activity_id, start_date, end_date, reason)
      values (${block.activityId}::bigint, ${block.startsAt}, ${block.endsAt}, ${block.reason})
      returning id::text as id, activity_id::text as "activityId",
        (select name from ${sql.table(`${block.schema}.activities`)} where id = activity_id) as "activityName",
        start_date as "startsAt", end_date as "endsAt", reason
    `.execute(executor);
    return created;
  }

  async remove(executor: QueryExecutorProvider, schema: string, id: string, now: Date) {
    const { rows } = await sql`
      update ${sql.table(`${schema}.blocks`)} set status = 'cancelled', updated_at = ${now}
      where id = ${id} and status in ('scheduled', 'in_progress')
      returning id
    `.execute(executor);
    return rows.length > 0;
  }

  async audit(executor: QueryExecutorProvider, schema: string, actorId: string, action: string, blockId: string,
    detail: Record<string, unknown>, now: Date) {
    await sql`
      insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result, detail, created_at)
      values (${actorId}, ${action}, 'block', ${blockId}, 'success', ${JSON.stringify(detail)}::jsonb, ${now})
    `.execute(executor);
  }
}
