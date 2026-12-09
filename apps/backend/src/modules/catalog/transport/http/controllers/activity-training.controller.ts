import { Body, Controller, Get, Param, Patch, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../../../identity/transport/student-access.guard";
import { validateIds } from "../../../../reservations/transport/reservation.controller";
import { ActivityTrainingService } from "../../../domain/services/activity-training.service";
import { ActivityTrainingBody } from "../dto/activity-training.dto";

@ApiTags("Training configuration")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("laboratories/:laboratoryId")
export class ActivityTrainingController {
  constructor(private readonly training: ActivityTrainingService) {}

  @Get("training-configuration")
  list(@Param("laboratoryId") lab: string, @Req() request: InstitutionalRequest) {
    validateIds(lab);
    return this.training.list(lab, request.actor);
  }

  @Get("activities/:activityId/training")
  read(@Param("laboratoryId") lab: string, @Param("activityId") activity: string, @Req() request: InstitutionalRequest) {
    validateIds(lab, activity);
    return this.training.configure(lab, activity, request.actor);
  }

  @Patch("activities/:activityId/training")
  save(@Param("laboratoryId") lab: string, @Param("activityId") activity: string,
    @Req() request: InstitutionalRequest, @Body() body: ActivityTrainingBody) {
    validateIds(lab, activity);
    return this.training.configure(lab, activity, request.actor, body);
  }
}
