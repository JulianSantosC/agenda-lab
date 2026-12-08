import { Injectable, NotFoundException } from "@nestjs/common";
import type { Notification } from "../entities/notification.entity";
import { NotificationsRepository } from "../repositories/notifications.repository";

// HU-31: marks a notification as read. repeating it keeps it read.
@Injectable()
export class MarkNotificationReadUseCase {
  constructor(private readonly notifications: NotificationsRepository) {}

  async execute(userId: string, laboratoryId: string, notificationId: string): Promise<Notification> {
    const notification = await this.notifications.markAsRead(userId, laboratoryId, notificationId);
    // The same answer for a missing notification and for one owned by another user.
    if (!notification) throw new NotFoundException("No encontramos la notificación.");
    return notification;
  }
}