import { BadRequestException, Controller, Get, Header, Param, Query, Req, StreamableFile, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { lateEventTypes } from "../domain/entities/compliance-report.entity";
import { exportKinds, type ExportKind } from "../domain/entities/export.entity";
import { ExportReportUseCase } from "../domain/use-cases/export-report.use-case";

const date = /^\d{4}-\d{2}-\d{2}$/;
const identifier = /^[1-9]\d{0,18}$/;

// The filters are the same ones the report screens use; each export reads only the ones that apply to it.
class ExportQuery {
  @ApiPropertyOptional({ example: "2026-11-01", description: "First day of the period (Colombia time). Defaults to 30 days before `to`." })
  @IsOptional()
  @Matches(date, { message: "Ingrese una fecha inicial válida." })
  from?: string;

  @ApiPropertyOptional({ example: "2026-11-30", description: "Last day of the period (Colombia time). Defaults to today." })
  @IsOptional()
  @Matches(date, { message: "Ingrese una fecha final válida." })
  to?: string;

  @ApiPropertyOptional({ description: "Restricts the export to one activity." })
  @IsOptional()
  @Matches(identifier, { message: "Seleccione una actividad válida." })
  activityId?: string;

  @ApiPropertyOptional({ description: "A reservation state in the reservations export, or a note state (active, exhausted) in the users with a note export." })
  @IsOptional()
  @IsString({ message: "Seleccione un estado válido." })
  @MaxLength(50, { message: "Seleccione un estado válido." })
  status?: string;

  @ApiPropertyOptional({ example: "2026-10-01", description: "No-show export only: first day of the period to compare with." })
  @IsOptional()
  @Matches(date, { message: "Ingrese una fecha inicial de comparación válida." })
  compareFrom?: string;

  @ApiPropertyOptional({ example: "2026-10-31", description: "No-show export only: last day of the period to compare with." })
  @IsOptional()
  @Matches(date, { message: "Ingrese una fecha final de comparación válida." })
  compareTo?: string;

  @ApiPropertyOptional({ enum: lateEventTypes, description: "Late events export only." })
  @IsOptional()
  @IsIn(lateEventTypes, { message: "Seleccione un tipo de incumplimiento válido." })
  type?: string;

  @ApiPropertyOptional({ description: "Late events and users with a note exports: text searched in the user's name and email." })
  @IsOptional()
  @IsString({ message: "Ingrese un texto de búsqueda válido." })
  @MaxLength(100, { message: "El texto de búsqueda no puede superar 100 caracteres." })
  user?: string;

  @ApiPropertyOptional({ example: "2", description: "Late events export only: version of the activity rules." })
  @IsOptional()
  @Matches(/^[1-9]\d{0,4}$/, { message: "Ingrese una versión de reglas válida." })
  ruleVersion?: string;
}

// `status` is checked by each export, since its allowed values depend on the report.
@ApiTags("Laboratory report exports")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("laboratories/:laboratoryId/reports/exports")
export class ExportController {
  constructor(private readonly exports: ExportReportUseCase) {}

  @Get()
  describe(@Param("laboratoryId") laboratoryId: string, @Req() request: InstitutionalRequest) {
    return this.exports.describe(request.actor, this.laboratory(laboratoryId));
  }

  @Get(":kind")
  @Header("Cache-Control", "no-store")
  async download(@Param("laboratoryId") laboratoryId: string, @Param("kind") kind: string, @Query() query: ExportQuery, @Req() request: InstitutionalRequest) {
    if (!(exportKinds as readonly string[]).includes(kind)) throw new BadRequestException("Seleccione un reporte válido para exportar.");
    const file = await this.exports.execute(request.actor, this.laboratory(laboratoryId), kind as ExportKind, query);
    return new StreamableFile(Buffer.from(file.content, "utf8"), {
      type: "text/csv; charset=utf-8",
      disposition: `attachment; filename="${file.filename}"`,
    });
  }

  private laboratory(id: string) {
    if (!isDatabaseIdentifier(id)) throw new BadRequestException("Seleccione un laboratorio válido.");
    return id;
  }
}