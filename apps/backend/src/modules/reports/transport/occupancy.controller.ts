import { BadRequestException, Controller, Get, Param, Query, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsOptional, Matches } from "class-validator";
import { isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { GetOccupancyReportUseCase } from "../domain/use-cases/get-occupancy-report.use-case";

class OccupancyQuery {
  @ApiPropertyOptional({ example: "2026-12-01", description: "First day of the period (Colombia time). Defaults to 30 days before `to`." })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Ingrese una fecha inicial válida." })
  from?: string;

  @ApiPropertyOptional({ example: "2026-12-31", description: "Last day of the period (Colombia time). Defaults to today." })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Ingrese una fecha final válida." })
  to?: string;

  @ApiPropertyOptional({ description: "Restricts the report to one activity." })
  @IsOptional()
  @Matches(/^[1-9]\d{0,18}$/, { message: "Seleccione una actividad válida." })
  activityId?: string;
}

@ApiTags("Laboratory reports")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("laboratories/:laboratoryId/reports")
export class OccupancyController {
  constructor(private readonly occupancy: GetOccupancyReportUseCase) {}

  @Get("occupancy")
  get(@Param("laboratoryId") laboratoryId: string, @Query() query: OccupancyQuery, @Req() request: InstitutionalRequest) {
    if (!isDatabaseIdentifier(laboratoryId)) throw new BadRequestException("Seleccione un laboratorio válido.");
    return this.occupancy.execute(request.actor, laboratoryId, { from: query.from, to: query.to, activityId: query.activityId });
  }
}