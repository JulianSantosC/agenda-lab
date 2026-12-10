import { BadRequestException, Controller, Get, Param, Query, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { followUpStatuses, lateEventTypes } from "../domain/entities/compliance-report.entity";
import { GetFollowUpUsersUseCase } from "../domain/use-cases/get-follow-up-users.use-case";
import { GetLateEventsUseCase } from "../domain/use-cases/get-late-events.use-case";

const date = /^\d{4}-\d{2}-\d{2}$/;
const whole = /^[1-9]\d{0,4}$/;

class PagingQuery {
  @ApiPropertyOptional({ example: "1", description: "Page number, starting at 1." })
  @IsOptional()
  @Matches(whole, { message: "Seleccione una página válida." })
  page?: string;

  @ApiPropertyOptional({ example: "25", description: "Records per page, from 1 to 100. Defaults to 25." })
  @IsOptional()
  @Matches(whole, { message: "Indique un tamaño de página válido." })
  pageSize?: string;
}

class LateEventsQuery extends PagingQuery {
  @ApiPropertyOptional({ example: "2026-11-01", description: "First day of the period (Colombia time). Defaults to 30 days before `to`." })
  @IsOptional()
  @Matches(date, { message: "Ingrese una fecha inicial válida." })
  from?: string;

  @ApiPropertyOptional({ example: "2026-11-30", description: "Last day of the period (Colombia time). Defaults to today." })
  @IsOptional()
  @Matches(date, { message: "Ingrese una fecha final válida." })
  to?: string;

  @ApiPropertyOptional({ enum: lateEventTypes })
  @IsOptional()
  @IsIn(lateEventTypes, { message: "Seleccione un tipo de incumplimiento válido." })
  type?: string;

  @ApiPropertyOptional({ description: "Text searched in the user's name and email." })
  @IsOptional()
  @IsString({ message: "Ingrese un texto de búsqueda válido." })
  @MaxLength(100, { message: "El texto de búsqueda no puede superar 100 caracteres." })
  user?: string;

  @ApiPropertyOptional({ example: "2", description: "Version of the activity rules the reservation was booked under." })
  @IsOptional()
  @Matches(whole, { message: "Ingrese una versión de reglas válida." })
  ruleVersion?: string;
}

class FollowUpUsersQuery extends PagingQuery {
  @ApiPropertyOptional({ enum: followUpStatuses })
  @IsOptional()
  @IsIn(followUpStatuses, { message: "Seleccione un estado de nota válido." })
  status?: string;

  @ApiPropertyOptional({ description: "Text searched in the user's name and email." })
  @IsOptional()
  @IsString({ message: "Ingrese un texto de búsqueda válido." })
  @MaxLength(100, { message: "El texto de búsqueda no puede superar 100 caracteres." })
  user?: string;
}

@ApiTags("Laboratory reports")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("laboratories/:laboratoryId/reports")
export class ComplianceController {
  constructor(private readonly lateEvents: GetLateEventsUseCase, private readonly followUpUsers: GetFollowUpUsersUseCase) {}

  @Get("late-events")
  listLateEvents(@Param("laboratoryId") laboratoryId: string, @Query() query: LateEventsQuery, @Req() request: InstitutionalRequest) {
    return this.lateEvents.execute(request.actor, this.laboratory(laboratoryId), query);
  }

  @Get("follow-up-users")
  listFollowUpUsers(@Param("laboratoryId") laboratoryId: string, @Query() query: FollowUpUsersQuery, @Req() request: InstitutionalRequest) {
    return this.followUpUsers.execute(request.actor, this.laboratory(laboratoryId), query);
  }

  private laboratory(id: string) {
    if (!isDatabaseIdentifier(id)) throw new BadRequestException("Seleccione un laboratorio válido.");
    return id;
  }
}