import { BadRequestException, Controller, Get, Param, Patch, Query, Req, UseGuards } from "@nestjs/common";
import {
  ApiCookieAuth, ApiNotFoundResponse, ApiOkResponse, ApiParam, ApiProperty, ApiPropertyOptional, ApiTags,
} from "@nestjs/swagger";
import { IsIn, IsOptional, Matches } from "class-validator";
import { isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import type { Notification } from "../domain/entities/notification.entity";
import { ListNotificationsUseCase } from "../domain/use-cases/list-notifications.use-case";
import { MarkNotificationReadUseCase } from "../domain/use-cases/mark-notification-read.use-case";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

// Notification ids repeat across laboratory schemas, so the public id joins both: "<laboratoryId>-<id>".
const notificationIdPattern = /^([1-9]\d{0,18})-([1-9]\d{0,18})$/;

class NotificationListParameters {
  @IsOptional()
  @IsIn(["true", "false"], { message: "Indique true para notificaciones leídas o false para las no leídas." })
  @ApiPropertyOptional({ enum: ["true", "false"], description: "Filters by read status. Omit it to list all." })
  read?: string;

  @IsOptional()
  @Matches(/^[1-9]\d{0,2}$/, { message: "Ingrese un límite entero positivo." })
  @ApiPropertyOptional({ example: "50", description: `Maximum ${MAX_LIMIT}. Defaults to ${DEFAULT_LIMIT}.` })
  limit?: string;
}

class NotificationResponse {
  @ApiProperty({ example: "1-42", description: "Opaque id; use it as is to mark the notification as read." })
  id!: string;

  @ApiProperty({ example: "1" })
  laboratoryId!: string;

  @ApiProperty()
  message!: string;

  @ApiProperty()
  read!: boolean;

  @ApiProperty()
  isGroup!: boolean;

  @ApiProperty({ type: String, nullable: true, example: "123" })
  reservationId!: string | null;

  @ApiProperty({ type: String, format: "date-time" })
  createdAt!: Date;
}

class NotificationListResponse {
  @ApiProperty({ type: [NotificationResponse] })
  items!: NotificationResponse[];

  @ApiProperty({ example: 3, description: "Unread notifications of the user across all laboratories." })
  unreadCount!: number;
}

function toResponse(notification: Notification): NotificationResponse {
  return {
    id: `${notification.laboratory_id}-${notification.id}`,
    laboratoryId: notification.laboratory_id,
    message: notification.message,
    read: notification.is_read,
    isGroup: notification.is_group,
    reservationId: notification.reservation_id,
    createdAt: notification.created_at,
  };
}

function parseNotificationId(value: string): { laboratoryId: string; notificationId: string } {
  const match = notificationIdPattern.exec(value);
  if (!match || !isDatabaseIdentifier(match[1]) || !isDatabaseIdentifier(match[2])) {
    throw new BadRequestException("Seleccione una notificación válida.");
  }
  return { laboratoryId: match[1], notificationId: match[2] };
}

// HU-31. Any authenticated user can read and update only their own notifications.
@ApiTags("Notifications")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("me/notifications")
export class NotificationController {
  constructor(
    private readonly listNotifications: ListNotificationsUseCase,
    private readonly markNotificationRead: MarkNotificationReadUseCase,
  ) {}

  @Get()
  @ApiOkResponse({ type: NotificationListResponse })
  async list(@Query() query: NotificationListParameters, @Req() request: InstitutionalRequest): Promise<NotificationListResponse> {
    const { notifications, unreadCount } = await this.listNotifications.execute({
      userId: request.actor.userId,
      read: query.read === undefined ? undefined : query.read === "true",
      limit: Math.min(Number(query.limit ?? DEFAULT_LIMIT), MAX_LIMIT),
    });
    return { items: notifications.map(toResponse), unreadCount };
  }

  @Patch(":notificationId")
  @ApiParam({ name: "notificationId", example: "1-42" })
  @ApiOkResponse({ type: NotificationResponse, description: "The notification, already marked as read." })
  @ApiNotFoundResponse({ description: "The notification does not exist or belongs to another user." })
  async markAsRead(@Param("notificationId") id: string, @Req() request: InstitutionalRequest): Promise<NotificationResponse> {
    const { laboratoryId, notificationId } = parseNotificationId(id);
    const notification = await this.markNotificationRead.execute(request.actor.userId, laboratoryId, notificationId);
    return toResponse(notification);
  }
}
