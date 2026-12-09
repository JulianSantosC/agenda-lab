import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../../../identity/transport/student-access.guard";
import { validateIds } from "../../../../reservations/transport/reservation.controller";
import { ManagedActivitiesService } from "../../../domain/services/managed-activities.service";
import { parseManagedActivity } from "../dto/managed-activity.dto";

@ApiTags("Activity management")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("laboratories/:laboratoryId/activities")
export class ManagedActivitiesController {
  constructor(private readonly activities: ManagedActivitiesService) {}

  @Get()
  list(@Param("laboratoryId") id: string, @Req() request: InstitutionalRequest) {
    validateIds(id);
    return this.activities.list(id, request.actor);
  }

  @Post()
  create(@Param("laboratoryId") id: string, @Req() request: InstitutionalRequest, @Body() body: unknown) {
    validateIds(id);
    const { settings } = parseManagedActivity(body);
    return this.activities.save(id, request.actor, settings);
  }

  @Patch(":activityId")
  update(@Param("laboratoryId") id: string, @Param("activityId") activityId: string,
    @Req() request: InstitutionalRequest, @Body() body: unknown) {
    validateIds(id, activityId);
    const { settings, revision, confirmation } = parseManagedActivity(body, true);
    return this.activities.save(id, request.actor, settings, activityId, revision, confirmation);
  }
}
