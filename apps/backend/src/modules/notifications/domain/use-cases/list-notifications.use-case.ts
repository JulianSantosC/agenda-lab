import { Injectable } from "@nestjs/common";
import type { Notification } from "../entities/notification.entity";
import { NotificationsRepository, type FindNotifications } from "../repositories/notifications.repository";

export type NotificationList = {
  notifications: Notification[];
  // Counts every unread notification, not only the ones returned in this page.
  unreadCount: number;
};

// HU-31: lists the notifications of one user and tells how many are still unread.
@Injectable()
export class ListNotificationsUseCase {
  constructor(private readonly notifications: NotificationsRepository) {}

  async execute(filter: FindNotifications): Promise<NotificationList> {
    const [notifications, unreadCount] = await Promise.all([
      this.notifications.findByUser(filter),
      this.notifications.countUnreadByUser(filter.userId),
    ]);
    return { notifications, unreadCount };
  }
}