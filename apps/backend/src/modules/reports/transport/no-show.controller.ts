import { BadRequestException, Controller, Get, Param, Query, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsOptional, Matches } from "class-validator";
import { isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { GetNoShowReportUseCase } from "../domain/use-cases/get-no-show-report.use-case";

const date = /^\d{4}-\d{2}-\d{2}$/;

class NoShowQuery {
  @ApiPropertyOptional({ example: "2026-11-01", description: "First day of the base period (Colombia time). Defaults to 30 days before `to`." })
  @IsOptional()
  @Matches(date, { message: "Ingrese una fecha inicial válida." })
  from?: string;

  @ApiPropertyOptional({ example: "2026-11-30", description: "Last day of the base period (Colombia time). Defaults to today." })
  @IsOptional()
  @Matches(date, { message: "Ingrese una fecha final válida." })
  to?: string;

  @ApiPropertyOptional({ example: "2026-10-01", description: "First day of the period to compare with. Requires `compareTo`." })
  @IsOptional()
  @Matches(date, { message: "Ingrese una fecha inicial de comparación válida." })
  compareFrom?: string;

  @ApiPropertyOptional({ example: "2026-10-31", description: "Last day of the period to compare with. Requires `compareFrom`." })
  @IsOptional()
  @Matches(date, { message: "Ingrese una fecha final de comparación válida." })
  compareTo?: string;

  @ApiPropertyOptional({ description: "Restricts the report to one activity." })
  @IsOptional()
  @Matches(/^[1-9]\d{0,18}$/, { message: "Seleccione una actividad válida." })
  activityId?: string;
}

@ApiTags("Laboratory reports")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("laboratories/:laboratoryId/reports")
export class NoShowController {
  constructor(private readonly noShows: GetNoShowReportUseCase) {}

  @Get("no-show")
  get(@Param("laboratoryId") laboratoryId: string, @Query() query: NoShowQuery, @Req() request: InstitutionalRequest) {
    if (!isDatabaseIdentifier(laboratoryId)) throw new BadRequestException("Seleccione un laboratorio válido.");
    return this.noShows.execute(request.actor, laboratoryId, query);
  }
}