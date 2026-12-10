import type { QueryExecutorProvider } from "kysely";

import type { Notification } from "../entities/notification.entity";

// Contains the required data to create a notification in one laboratory.
export type CreateNotification = {
  schema: string;
  userId: string;
  message: string;
  reservationId?: string | null;
  requestId?: string | null;
};

// Filters the notifications of one user across all laboratories.
export type FindNotifications = {
  userId: string;
  // Omit it to list both read and unread notifications.
  read?: boolean;
  limit: number;
};

export abstract class NotificationsRepository {
  // Receives the caller's executor so it can share the transaction
  // that changes the reservation (the notification exists only if it commits).
  abstract create(
    executor: QueryExecutorProvider,
    notification: CreateNotification,
  ): Promise<Notification>;

  // Lists the newest notifications of a user across every laboratory.
  abstract findByUser(filter: FindNotifications): Promise<Notification[]>;

  // Counts the unread notifications of a user across every laboratory.
  abstract countUnreadByUser(userId: string): Promise<number>;

  // Marks a notification as read. Returns null when it does not exist
  // or belongs to another user, so the caller cannot tell the difference.
  abstract markAsRead(
    userId: string,
    laboratoryId: string,
    notificationId: string,
  ): Promise<Notification | null>;
}