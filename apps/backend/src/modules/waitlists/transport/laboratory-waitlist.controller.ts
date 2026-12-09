import { BadRequestException, Controller, Get, Param, Query, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiExtraModels, ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiProperty, ApiPropertyOptional,
  ApiTags, ApiUnauthorizedResponse, getSchemaPath } from "@nestjs/swagger";
import { IsIn, IsOptional, Matches } from "class-validator";
import { databaseIdentifierPattern } from "../../../infrastructure/database/database-identifier";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { validateIds } from "../../reservations/transport/reservation.controller";
import { waitlistTypes, type WaitlistType } from "../../scheduling/domain/availability.service";
import { bogotaMidnight, datePattern } from "../../scheduling/transport/availability.controller";
import { type LaboratoryWaitlistGroup, LaboratoryWaitlistService } from "../domain/laboratory-waitlist.service";
import { type LaboratoryWaitlistFilter, type LaboratoryWaitlistRequest, waitlistStatuses, waitlistViews } from "../persistence/waitlist.repository";

class LaboratoryWaitlistQuery {
  @ApiPropertyOptional({ enum: waitlistViews, default: "active" })
  @IsOptional()
  @IsIn(waitlistViews, { message: "Seleccione una vista válida de las listas de espera." })
  view?: LaboratoryWaitlistFilter["view"];

  @ApiPropertyOptional({ format: "date", description: "Requested slot date in America/Bogota. Required for the resolved view." })
  @IsOptional()
  @Matches(datePattern, { message: "Ingrese la fecha en el formato AAAA-MM-DD." })
  date?: string;

  @ApiPropertyOptional({ example: "1" })
  @IsOptional()
  @Matches(databaseIdentifierPattern, { message: "Seleccione una actividad válida." })
  activityId?: string;

  @ApiPropertyOptional({ enum: waitlistTypes })
  @IsOptional()
  @IsIn(waitlistTypes, { message: "Seleccione un tipo de lista de espera válido." })
  type?: WaitlistType;
}

class LaboratoryWaitlistRequestResponse implements LaboratoryWaitlistRequest {
  @ApiProperty() id!: string;
  @ApiProperty() applicantName!: string;
  @ApiProperty({ type: Number, nullable: true }) attendees!: number | null;
  @ApiProperty({ type: String, format: "date-time" }) requestedAt!: Date;
  @ApiProperty() acceptsOtherSlot!: boolean;
  @ApiProperty({ enum: waitlistStatuses }) status!: LaboratoryWaitlistRequest["status"];
}

class WaitlistAvailabilityMetrics {
  @ApiProperty() availableAttendees!: number;
  @ApiProperty() pendingRequests!: number;
}

class WaitlistMinimumMetrics {
  @ApiProperty() accumulatedAttendees!: number;
  @ApiProperty() missingAttendees!: number;
}

class LaboratoryWaitlistGroupResponse implements LaboratoryWaitlistGroup {
  @ApiProperty() activityId!: string;
  @ApiProperty() activityName!: string;
  @ApiProperty() timeSlotId!: string;
  @ApiProperty({ type: String, format: "date-time" }) startsAt!: Date;
  @ApiProperty({ type: String, format: "date-time" }) endsAt!: Date;
  @ApiProperty({ enum: waitlistTypes }) type!: WaitlistType;
  @ApiProperty({ type: [LaboratoryWaitlistRequestResponse] }) requests!: LaboratoryWaitlistRequest[];
  @ApiProperty({ nullable: true, oneOf: [{ $ref: getSchemaPath(WaitlistAvailabilityMetrics) }, { $ref: getSchemaPath(WaitlistMinimumMetrics) }] })
  metrics!: LaboratoryWaitlistGroup["metrics"];
}

@ApiTags("Waitlists")
@ApiCookieAuth()
@ApiExtraModels(WaitlistAvailabilityMetrics, WaitlistMinimumMetrics)
@UseGuards(InstitutionalAccessGuard)
@Controller("laboratories/:laboratoryId/waitlist-entries")
export class LaboratoryWaitlistController {
  constructor(private readonly waitlists: LaboratoryWaitlistService) {}

  @Get()
  @ApiOkResponse({ type: [LaboratoryWaitlistGroupResponse] })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse()
  @ApiNotFoundResponse()
  list(@Param("laboratoryId") laboratoryId: string, @Query() query: LaboratoryWaitlistQuery, @Req() request: InstitutionalRequest) {
    const { view = "active", date, activityId, type } = query;
    validateIds(laboratoryId, ...(activityId ? [activityId] : []));
    if (view === "resolved") {
      if (!date) throw new BadRequestException("Seleccione la fecha de la franja para consultar solicitudes resueltas.");
      bogotaMidnight(date);
      if (date.startsWith("0000")) throw new BadRequestException("Ingrese una fecha válida para consultar las franjas.");
    } else if (date) {
      throw new BadRequestException("La fecha de la franja se aplica a las solicitudes resueltas.");
    }
    return this.waitlists.list(laboratoryId, request.actor, { view, date, activityId, type });
  }
}
