import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../identity/transport/student-access.guard";
import { NotificationRepository } from "./persistence/notification.repository";

@ApiTags("Notifications")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("me/notifications")
export class NotificationController {
  constructor(private readonly notifications: NotificationRepository) {}

  @Get()
  list(@Req() request: InstitutionalRequest) {
    return this.notifications.listOwn(request.actor.userId);
  }
}
