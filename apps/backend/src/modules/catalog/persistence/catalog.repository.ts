import { Injectable } from "@nestjs/common";
import { sql } from "kysely";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import type { ReservationTransaction } from "../../reservations/persistence/reservation.repository";

interface Laboratory {
  id: string;
  name: string;
  schema: string;
}

interface Activity {
  id: string;
  name: string;
  description: string | null;
  additionalNote: string | null;
  durationMinutes: number;
  minAttendees: number;
  maxAttendees: number;
  requiresTraining: boolean;
  requiresAdminApproval: boolean;
  requiresInstructorEndorsement: boolean;
  providedEquipment: string | null;
  requiredEquipment: string | null;
  guided: boolean;
  cancellationNoticeMinutes: number;
  rescheduleNoticeMinutes: number;
  isTraining: boolean;
}

@Injectable()
export class CatalogRepository {
  constructor(private readonly database: DatabaseService) {}

  async isInactive(laboratoryId: string, activityId: string) {
    const { rows: [laboratory] } = await sql<{ schema: string }>`
      select schema_name as schema from public.laboratories where id = ${laboratoryId} and status = 'active'
    `.execute(this.database.db);
    if (!laboratory) return false;
    const { rows } = await sql`
      select 1 from ${sql.table(`${laboratory.schema}.activities`)} where id = ${activityId} and not is_active
    `.execute(this.database.db);
    return rows.length > 0;
  }

  async updateDailyLimit(transaction: ReservationTransaction, id: string, schema: string, actor: string, previous: number, limit: number) {
    await sql`update public.laboratories set daily_reservation_limit = ${limit} where id = ${id}`.execute(transaction);
    await sql`
      insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, entity_id, result, detail)
      values (${actor}, 'laboratory.daily_reservation_limit_updated', 'laboratory', ${id}, 'success',
        jsonb_build_object('previous', ${previous}::integer, 'current', ${limit}::integer))
    `.execute(transaction);
  }

  subscribeToTraining(laboratoryId: string, activityId: string, userId: string) {
    return this.database.db.transaction().execute(async (transaction) => {
      const { rows: [lab] } = await sql<{ schema: string }>`
        select schema_name as schema from public.laboratories
        where id = ${laboratoryId} and status = 'active' for update
      `.execute(transaction);
      if (!lab) return "unavailable";
      const activities = sql.table(`${lab.schema}.activities`);
      const rules = sql.table(`${lab.schema}.activity_rules`);
      const { rows: [practice] } = await sql<{ published: boolean }>`
        select exists (
          select 1 from ${activities} training
          where training.training_for_activity_id = practice.id and training.is_active
        ) as published
        from ${activities} practice
        where practice.id = ${activityId} and practice.is_active and practice.type = 'normal'
          and (select requires_training from ${rules} where activity_id = practice.id order by version desc limit 1)
      `.execute(transaction);
      if (!practice) return "unavailable";
      if (practice.published) return "published";
      await sql`
        insert into ${sql.table(`${lab.schema}.training_publication_subscriptions`)} (activity_id, user_id)
        values (${activityId}, ${userId}) on conflict do nothing
      `.execute(transaction);
      return "subscribed";
    });
  }

  list(laboratoryId?: string, activityId?: string, trainingFor?: string, includeTrainingDetail = false) {
    return this.database.db.transaction()
      .setIsolationLevel("repeatable read")
      .setAccessMode("read only")
      .execute(async (transaction) => {
        const { rows: laboratories } = await sql<Laboratory>`
          select id::text as id, name, schema_name as schema
          from public.laboratories
          where status = 'active'
            and (${laboratoryId ?? null}::bigint is null or id = ${laboratoryId ?? null}::bigint)
          order by name, id
        `.execute(transaction);

        const catalog = [];
        for (const laboratory of laboratories) {
          const activities = sql.table(`${laboratory.schema}.activities`);
          const rules = sql.table(`${laboratory.schema}.activity_rules`);
          const { rows } = await sql<Activity>`
            select activity.id::text as id, activity.name, activity.description,
              activity.additional_note as "additionalNote", rule.duration as "durationMinutes",
              rule.cancellation_notice_minutes as "cancellationNoticeMinutes",
              rule.reschedule_notice_minutes as "rescheduleNoticeMinutes", activity.type = 'training' as "isTraining",
              rule.min_participants as "minAttendees", rule.max_participants as "maxAttendees",
              rule.requires_training as "requiresTraining", rule.is_guided as guided,
              rule.requires_admin_approval as "requiresAdminApproval",
              rule.requires_instructor_endorsement as "requiresInstructorEndorsement",
              rule.provided_equipment as "providedEquipment", rule.required_equipment as "requiredEquipment"
            from ${activities} activity
            join lateral (
              select * from ${rules}
              where activity_id = activity.id
              order by version desc
              limit 1
            ) rule on true
            where activity.is_active and (
              (${trainingFor ?? null}::bigint is null and activity.type <> 'training') or
              (activity.type = 'training' and (${includeTrainingDetail} or activity.training_for_activity_id = ${trainingFor ?? null}::bigint)
                and exists (select 1 from ${activities} practice where practice.id = activity.training_for_activity_id and practice.is_active))
            )
              and (${activityId ?? null}::bigint is null or activity.id = ${activityId ?? null}::bigint)
            order by activity.name, activity.id
          `.execute(transaction);
          catalog.push(...rows.map((activity) => ({
            ...activity, laboratoryId: laboratory.id, laboratoryName: laboratory.name,
          })));
        }
        return catalog;
      });
  }
}
