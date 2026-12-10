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

  @Get(":activityId/cancellation-impact")
  cancellationImpact(@Param("laboratoryId") id: string, @Param("activityId") activityId: string,
    @Req() request: InstitutionalRequest) {
    validateIds(id, activityId);
    return this.activities.cancel(id, activityId, request.actor);
  }

  @Post(":activityId/cancellations")
  @HttpCode(200)
  cancel(@Param("laboratoryId") id: string, @Param("activityId") activityId: string,
    @Req() request: InstitutionalRequest, @Body() body: { reason?: unknown; confirmation?: unknown }) {
    validateIds(id, activityId);
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    if (!reason || reason.length > 500) throw new BadRequestException("Ingrese un motivo de hasta 500 caracteres.");
    const confirmation = body?.confirmation;
    if (confirmation !== undefined && (typeof confirmation !== "string" || !/^[a-f0-9]{64}$/.test(confirmation))) {
      throw new BadRequestException("Revise las reservas afectadas y confirme la cancelación.");
    }
    return this.activities.cancel(id, activityId, request.actor, { reason, confirmation });
  }

  @Patch(":activityId")
  update(@Param("laboratoryId") id: string, @Param("activityId") activityId: string,
    @Req() request: InstitutionalRequest, @Body() body: unknown) {
    validateIds(id, activityId);
    const { settings, revision, confirmation } = parseManagedActivity(body, true);
    return this.activities.save(id, request.actor, settings, activityId, revision, confirmation);
  }
}
