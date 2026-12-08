import { Injectable } from "@nestjs/common";
import { sql } from "kysely";
import { DatabaseService } from "../../../infrastructure/database/database.service";

interface Notification {
  id: string;
  laboratoryId: string;
  reservationId: string | null;
  isGroup: boolean;
  message: string;
  createdAt: Date;
  isRead: boolean;
}

@Injectable()
export class NotificationRepository {
  constructor(private readonly database: DatabaseService) {}

  listOwn(userId: string) {
    return this.database.db.transaction().setIsolationLevel("repeatable read").execute(async (transaction) => {
      const { rows: laboratories } = await sql<{ id: string; schema_name: string }>`
        select id::text, schema_name from public.laboratories order by id
      `.execute(transaction);
      const notifications: Notification[] = [];
      for (const { id, schema_name: schema } of laboratories) {
        const { rows } = await sql<Notification>`
          select notice.id::text, ${id}::text as "laboratoryId", notice.reservation_id::text as "reservationId",
            notice.message, notice.is_read as "isRead", notice.created_at as "createdAt",
            coalesce(reservation.type = 'teaching_practice', false) as "isGroup"
          from ${sql.table(`${schema}.notifications`)} notice
          left join ${sql.table(`${schema}.reservations`)} reservation
            on reservation.id = notice.reservation_id and reservation.user_id = notice.user_id
          where notice.user_id = ${userId}
          order by notice.created_at desc, notice.id desc limit 100
        `.execute(transaction);
        notifications.push(...rows);
        await sql`insert into ${sql.table(`${schema}.audit_logs`)} (user_id, action, entity, result)
          values (${userId}, 'notification.list_own', 'notification', 'success')`.execute(transaction);
      }
      return notifications.sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime()).slice(0, 100);
    });
  }
}
