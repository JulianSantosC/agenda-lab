import { BadRequestException, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { INSTRUCTOR_ROLE_NAME, STUDENT_ROLE_NAME } from "../../identity/domain/services/user-identity.service";
import { BookingAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { CatalogRepository } from "../persistence/catalog.repository";

@ApiTags("Catalog")
@ApiCookieAuth()
@UseGuards(BookingAccessGuard)
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogRepository) {}

  @Get("catalog/activities")
  async list(@Req() request: InstitutionalRequest, @Query("laboratoryId") laboratoryId?: string, @Query("trainingFor") trainingFor?: string) {
    if (trainingFor !== undefined && (typeof laboratoryId !== "string" || typeof trainingFor !== "string" || ![laboratoryId, trainingFor].every(isDatabaseIdentifier))) {
      throw new BadRequestException("Seleccione un laboratorio y una actividad válidos.");
    }
    if (trainingFor !== undefined && request.actor.role === INSTRUCTOR_ROLE_NAME) return [];
    const activities = await this.catalog.list(trainingFor === undefined ? undefined : laboratoryId, undefined, trainingFor);
    return request.actor.role === INSTRUCTOR_ROLE_NAME
      ? activities.map((activity) => ({ ...activity, bookingForGroup: true, requiresInstructorEndorsement: false }))
      : activities;
  }

  @Post("laboratories/:laboratoryId/activities/:activityId/training-subscription")
  async subscribe(@Param("laboratoryId") laboratoryId: string, @Param("activityId") activityId: string, @Req() request: InstitutionalRequest) {
    if (request.actor.role !== STUDENT_ROLE_NAME) throw new ForbiddenException("Solo los estudiantes pueden solicitar este aviso.");
    if (![laboratoryId, activityId].every(isDatabaseIdentifier)) {
      throw new BadRequestException("Seleccione un laboratorio y una actividad válidos.");
    }
    const status = await this.catalog.subscribeToTraining(laboratoryId, activityId, request.actor.userId);
    if (status === "unavailable") throw new NotFoundException("La actividad seleccionada ya no está disponible.");
    return { status };
  }

  @Get("laboratories/:laboratoryId/activities/:activityId")
  async detail(@Param("laboratoryId") laboratoryId: string, @Param("activityId") activityId: string, @Req() request: InstitutionalRequest) {
    if (![laboratoryId, activityId].every(isDatabaseIdentifier)) {
      throw new BadRequestException("Seleccione un laboratorio y una actividad válidos.");
    }
    const [activity] = await this.catalog.list(laboratoryId, activityId, undefined, request.actor.role !== INSTRUCTOR_ROLE_NAME);
    if (!activity) {
      if (await this.catalog.isInactive(laboratoryId, activityId)) {
        throw new NotFoundException({ code: "activity_inactive", message: "Esta actividad está inactiva. Consulte otra actividad en el catálogo." });
      }
      throw new NotFoundException("La actividad seleccionada ya no está disponible.");
    }
    return request.actor.role === INSTRUCTOR_ROLE_NAME
      ? { ...activity, bookingForGroup: true, requiresInstructorEndorsement: false } : activity;
  }
}
