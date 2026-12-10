import { BadRequestException, Controller, ForbiddenException, Get, Param, Query, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOkResponse, ApiParam, ApiProperty, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsIn, IsOptional, Matches } from "class-validator";
import { databaseIdentifierPattern, isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { STUDENT_ROLE_NAME } from "../../identity/domain/services/user-identity.service";
import { BookingAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { activityBookingReasons, AvailabilityService, slotUnavailableReasons, waitlistTypes,
  type ActivityBookingReason, type SlotUnavailableReason, type WaitlistType } from "../domain/availability.service";

export const datePattern = /^\d{4}-\d{2}-\d{2}$/;
class AvailabilityParameters {
  @Matches(databaseIdentifierPattern, { message: "Seleccione una actividad válida." })
  @ApiProperty({ example: "1" })
  activityId!: string;

  @Matches(datePattern, { message: "Ingrese una fecha inicial en el formato AAAA-MM-DD." })
  @ApiProperty({ example: "2026-12-01" })
  from!: string;

  @Matches(datePattern, { message: "Ingrese una fecha final en el formato AAAA-MM-DD." })
  @ApiProperty({ example: "2026-12-08", description: "Exclusive date in America/Bogota." })
  to!: string;

  @IsOptional()
  @Matches(/^[1-9]\d{0,4}$/, { message: "Ingrese un número entero positivo de asistentes." })
  @ApiPropertyOptional({ example: "2" })
  attendees?: string;

  @IsOptional()
  @IsIn(["true", "false"], { message: "Indique si desea consultar las listas de espera." })
  @ApiPropertyOptional({ enum: ["true", "false"] })
  includeWaitlist?: string;

  @IsOptional()
  @IsIn(["true", "false"], { message: "Indique si desea consultar los motivos de disponibilidad." })
  @ApiPropertyOptional({ enum: ["true", "false"], description: "Includes booking restrictions for the authenticated student." })
  includeBookingReasons?: string;
}

export class AvailableSlotResponse {
  @ApiProperty({ example: "1" })
  id!: string;

  @ApiProperty({ type: String, format: "date-time" })
  startsAt!: Date;

  @ApiProperty({ type: String, format: "date-time" })
  endsAt!: Date;

  @ApiProperty({ example: 4 })
  availableAttendees!: number;

  @ApiPropertyOptional({ enum: waitlistTypes, nullable: true })
  waitlistType?: WaitlistType | null;

  @ApiPropertyOptional({ enum: slotUnavailableReasons })
  unavailableReason?: SlotUnavailableReason;
}

class BookingContextResponse {
  @ApiProperty({ enum: activityBookingReasons, nullable: true })
  activityReason!: ActivityBookingReason | null;

  @ApiProperty({ type: Number, nullable: true })
  dailyLimit!: number | null;

  @ApiProperty()
  requiresFollowUpReview!: boolean;
}

class AvailabilityResponse {
  @ApiProperty({ type: [AvailableSlotResponse] })
  slots!: AvailableSlotResponse[];

  @ApiProperty({ type: String, format: "date", nullable: true })
  nextAvailableDate!: string | null;

  @ApiPropertyOptional({ type: BookingContextResponse })
  booking?: BookingContextResponse;
}

export function bogotaMidnight(value: string): Date {
  const date = new Date(`${value}T00:00:00-05:00`);
  if (!Number.isFinite(date.getTime()) || !date.toISOString().startsWith(value)) {
    throw new BadRequestException("Ingrese fechas válidas para consultar las franjas.");
  }
  return date;
}

@ApiTags("Availability")
@ApiCookieAuth()
@UseGuards(BookingAccessGuard)
@Controller("laboratories/:laboratoryId/availability")
export class AvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}

  @Get()
  @ApiOkResponse({ type: AvailabilityResponse })
  @ApiParam({ name: "laboratoryId", example: "1" })
  async list(@Param("laboratoryId") laboratoryId: string, @Query() query: AvailabilityParameters, @Req() request: InstitutionalRequest) {
    if (![laboratoryId, query.activityId].every(isDatabaseIdentifier)) {
      throw new BadRequestException("Seleccione un laboratorio y una actividad válidos.");
    }
    const from = bogotaMidnight(query.from);
    const to = bogotaMidnight(query.to);
    if (from >= to) {
      throw new BadRequestException("La fecha final debe ser posterior a la fecha inicial.");
    }
    if (to.getTime() - from.getTime() > 31 * 86_400_000) {
      throw new BadRequestException("Seleccione un rango de consulta de máximo 31 días.");
    }
    const attendees = query.attendees === undefined ? undefined : Number(query.attendees);
    if (attendees !== undefined && attendees > 32_767) {
      throw new BadRequestException("Ingrese una cantidad de asistentes válida.");
    }
    const includeWaitlist = query.includeWaitlist === "true";
    const includeBookingReasons = query.includeBookingReasons === "true";
    if (includeWaitlist && request.actor.role !== STUDENT_ROLE_NAME) {
      throw new ForbiddenException("La lista de espera está disponible para estudiantes.");
    }
    if (includeBookingReasons && request.actor.role !== STUDENT_ROLE_NAME) {
      throw new ForbiddenException("Esta consulta de motivos está disponible para estudiantes.");
    }
    return this.availability.list({ laboratoryId, activityId: query.activityId, from, to, attendees, includeWaitlist,
      studentId: includeBookingReasons ? request.actor.userId : undefined });
  }
}
