import { BadRequestException, Body, Controller, Get, HttpCode, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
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

  @Post(":activityId/cancellations")
  @HttpCode(200)
  cancel(@Param("laboratoryId") id: string, @Param("activityId") activityId: string,
    @Req() request: InstitutionalRequest, @Body() body: Record<string, unknown>) {
    validateIds(id, activityId);
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    if (!reason || reason.length > 500) throw new BadRequestException("Ingrese un motivo de cancelación de hasta 500 caracteres.");
    return this.activities.cancel(id, request.actor, activityId, reason, typeof body.confirmation === "string" ? body.confirmation : undefined);
  }
}
