import { BadRequestException, Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOkResponse, ApiParam, ApiProperty, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsOptional, Matches } from "class-validator";
import { databaseIdentifierPattern, isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { BookingAccessGuard } from "../../identity/transport/student-access.guard";
import { AvailabilityService } from "../domain/availability.service";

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
}

class AvailabilityResponse {
  @ApiProperty({ type: [AvailableSlotResponse] })
  slots!: AvailableSlotResponse[];

  @ApiProperty({ type: String, format: "date", nullable: true })
  nextAvailableDate!: string | null;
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
  async list(@Param("laboratoryId") laboratoryId: string, @Query() query: AvailabilityParameters) {
    if (![laboratoryId, query.activityId].every(isDatabaseIdentifier)) {
      throw new BadRequestException("Seleccione un laboratorio y una actividad válidos.");
    }
    const from = bogotaMidnight(query.from);
    const to = bogotaMidnight(query.to);
    if (from >= to) {
      throw new BadRequestException("La fecha final debe ser posterior a la fecha inicial.");
    }
    const attendees = query.attendees === undefined ? undefined : Number(query.attendees);
    if (attendees !== undefined && attendees > 32_767) {
      throw new BadRequestException("Ingrese una cantidad de asistentes válida.");
    }
    return this.availability.list({ laboratoryId, activityId: query.activityId, from, to, attendees });
  }
}
