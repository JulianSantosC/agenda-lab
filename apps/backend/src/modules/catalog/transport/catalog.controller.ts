import { BadRequestException, Controller, Get, NotFoundException, Param, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { StudentAccessGuard } from "../../identity/transport/student-access.guard";
import { CatalogRepository } from "../persistence/catalog.repository";

@ApiTags("Catalog")
@ApiCookieAuth()
@UseGuards(StudentAccessGuard)
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogRepository) {}

  @Get("catalog/activities")
  list() {
    return this.catalog.list();
  }

  @Get("laboratories/:laboratoryId/activities/:activityId")
  async detail(@Param("laboratoryId") laboratoryId: string, @Param("activityId") activityId: string) {
    if (![laboratoryId, activityId].every(isDatabaseIdentifier)) {
      throw new BadRequestException("Seleccione un laboratorio y una actividad válidos.");
    }
    const [activity] = await this.catalog.list(laboratoryId, activityId);
    if (!activity) throw new NotFoundException("La actividad seleccionada ya no está disponible.");
    return activity;
  }
}
