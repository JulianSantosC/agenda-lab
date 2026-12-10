import { BadRequestException, Controller, Get, NotFoundException, Param, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { INSTRUCTOR_ROLE_NAME } from "../../identity/domain/services/user-identity.service";
import { BookingAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { CatalogRepository } from "../persistence/catalog.repository";

@ApiTags("Catalog")
@ApiCookieAuth()
@UseGuards(BookingAccessGuard)
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogRepository) {}

  @Get("catalog/activities")
  async list(@Req() request: InstitutionalRequest) {
    const activities = await this.catalog.list();
    return request.actor.role === INSTRUCTOR_ROLE_NAME
      ? activities.map((activity) => ({ ...activity, bookingForGroup: true, requiresInstructorEndorsement: false }))
      : activities;
  }

  @Get("laboratories/:laboratoryId/activities/:activityId")
  async detail(@Param("laboratoryId") laboratoryId: string, @Param("activityId") activityId: string, @Req() request: InstitutionalRequest) {
    if (![laboratoryId, activityId].every(isDatabaseIdentifier)) {
      throw new BadRequestException("Seleccione un laboratorio y una actividad válidos.");
    }
    const [activity] = await this.catalog.list(laboratoryId, activityId);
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
