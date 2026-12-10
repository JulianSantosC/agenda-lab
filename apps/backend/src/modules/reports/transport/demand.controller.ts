import { BadRequestException, Controller, Get, Param, Query, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsOptional, Matches } from "class-validator";
import { isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { GetDemandReportUseCase } from "../domain/use-cases/get-demand-report.use-case";

const date = /^\d{4}-\d{2}-\d{2}$/;

class DemandQuery {
  @ApiPropertyOptional({ example: "2026-11-01", description: "First day of the period (Colombia time). Defaults to 30 days before `to`." })
  @IsOptional()
  @Matches(date, { message: "Ingrese una fecha inicial válida." })
  from?: string;

  @ApiPropertyOptional({ example: "2026-11-30", description: "Last day of the period (Colombia time). Defaults to today." })
  @IsOptional()
  @Matches(date, { message: "Ingrese una fecha final válida." })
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
export class DemandController {
  constructor(private readonly demand: GetDemandReportUseCase) {}

  @Get("demand")
  get(@Param("laboratoryId") laboratoryId: string, @Query() query: DemandQuery, @Req() request: InstitutionalRequest) {
    if (!isDatabaseIdentifier(laboratoryId)) throw new BadRequestException("Seleccione un laboratorio válido.");
    return this.demand.execute(request.actor, laboratoryId, query);
  }
}