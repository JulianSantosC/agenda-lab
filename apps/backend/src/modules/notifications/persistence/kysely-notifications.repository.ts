import { Injectable } from "@nestjs/common";
import { sql, type QueryExecutorProvider } from "kysely";

import { DatabaseService } from "../../../infrastructure/database/database.service";

import type { Notification } from "../domain/entities/notification.entity";

import {
  NotificationsRepository,
  type CreateNotification,
  type FindNotifications,
} from "../domain/repositories/notifications.repository";

import { assertLaboratorySchema } from "./email-outbox.repository";

type LaboratoryRef = { id: string; schema_name: string };

@Injectable()
export class KyselyNotificationsRepository implements NotificationsRepository {
  constructor(private readonly database: DatabaseService) {}

  // Creates a notification inside the laboratory schema, using the caller's executor.
  async create(
    executor: QueryExecutorProvider,
    notification: CreateNotification,
  ): Promise<Notification> {
    const table = sql.id(assertLaboratorySchema(notification.schema), "notifications");

    const { rows } = await sql<Notification>`
      insert into ${table} (user_id, message, reservation_id, request_id)
      values (
        ${notification.userId},
        ${notification.message},
        ${notification.reservationId ?? null},
        ${notification.requestId ?? null}
      )
      returning id::text as id,
                (select l.id::text from public.laboratories l where l.schema_name = ${notification.schema}) as laboratory_id,
                user_id::text as user_id,
                message,
                is_read,
                request_id::text as request_id,
                reservation_id::text as reservation_id,
                created_at,
                updated_at
    `.execute(executor);

    return rows[0];
  }

  // Lists the newest notifications of the user, newest first.
  async findByUser(filter: FindNotifications): Promise<Notification[]> {
    const laboratories = await this.laboratories();
    if (laboratories.length === 0) return [];

    const readClause = filter.read === undefined ? sql`` : sql` and n.is_read = ${filter.read}`;
    const selects = laboratories.map(
      (laboratory) => sql`
        select ${laboratory.id}::text as laboratory_id,
               n.id::text as id,
               n.user_id::text as user_id,
               n.message,
               n.is_read,
               n.request_id::text as request_id,
               n.reservation_id::text as reservation_id,
               n.created_at,
               n.updated_at
        from ${this.notificationsTable(laboratory)} n
        where n.user_id = ${filter.userId}${readClause}
      `,
    );

    const { rows } = await sql<Notification>`
      select *
      from (${sql.join(selects, sql` union all `)}) as all_notifications
      order by created_at desc, id::bigint desc
      limit ${filter.limit}
    `.execute(this.database.db);

    return rows;
  }

  // Counts the unread notifications of the user in every laboratory.
  async countUnreadByUser(userId: string): Promise<number> {
    const laboratories = await this.laboratories();
    if (laboratories.length === 0) return 0;

    const selects = laboratories.map(
      (laboratory) => sql`
        select 1
        from ${this.notificationsTable(laboratory)} n
        where n.user_id = ${userId} and not n.is_read
      `,
    );

    const { rows } = await sql<{ count: number }>`
      select count(*)::int as count
      from (${sql.join(selects, sql` union all `)}) as unread
    `.execute(this.database.db);

    return rows[0].count;
  }

  // Marks the notification as read only when it belongs to the user.
  async markAsRead(
    userId: string,
    laboratoryId: string,
    notificationId: string,
  ): Promise<Notification | null> {
    const { rows: [laboratory] } = await sql<LaboratoryRef>`
      select id::text as id, schema_name
      from public.laboratories
      where id = ${laboratoryId}
    `.execute(this.database.db);

    if (!laboratory) return null;

    const { rows } = await sql<Notification>`
      update ${this.notificationsTable(laboratory)}
      set is_read = true, updated_at = statement_timestamp()
      where id = ${notificationId} and user_id = ${userId}
      returning id::text as id,
                ${laboratory.id}::text as laboratory_id,
                user_id::text as user_id,
                message,
                is_read,
                request_id::text as request_id,
                reservation_id::text as reservation_id,
                created_at,
                updated_at
    `.execute(this.database.db);

    return rows[0] ?? null;
  }

  private async laboratories(): Promise<LaboratoryRef[]> {
    const { rows } = await sql<LaboratoryRef>`
      select id::text as id, schema_name
      from public.laboratories
      order by id
    `.execute(this.database.db);

    return rows;
  }

  // The schema name comes from the database but is validated before being used as an identifier.
  private notificationsTable(laboratory: LaboratoryRef) {
    return sql.id(assertLaboratorySchema(laboratory.schema_name), "notifications");
  }
}