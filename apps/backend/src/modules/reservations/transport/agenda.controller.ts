import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags, OmitType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsInt, IsOptional, IsString, Length, Matches, Min } from "class-validator";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { bogotaMidnight, datePattern } from "../../scheduling/transport/availability.controller";
import { ReservationService } from "../domain/reservation.service";
import { OwnReservationResponse } from "./own-reservations.controller";
import { validateIds } from "./reservation.controller";

class AgendaQuery {
  @ApiProperty({ format: "date", description: "Calendar date in America/Bogota." })
  @Matches(datePattern, { message: "Ingrese la fecha en el formato AAAA-MM-DD." })
  date!: string;

  @IsOptional()
  @ApiProperty({ required: false, format: "date", description: "Last calendar date of a weekly query, inclusive." })
  @Matches(datePattern, { message: "Ingrese la fecha final en el formato AAAA-MM-DD." })
  to?: string;
}

class AgendaContextQuery {
  @ApiProperty({ format: "date" })
  @Matches(datePattern, { message: "Ingrese la fecha inicial en el formato AAAA-MM-DD." })
  from!: string;

  @ApiProperty({ format: "date", description: "Inclusive date in America/Bogota." })
  @Matches(datePattern, { message: "Ingrese la fecha final en el formato AAAA-MM-DD." })
  to!: string;
}

// The agenda covers one day or, at most, one week.
function agendaRange(from: string, to: string = from) {
  const days = (bogotaMidnight(to).getTime() - bogotaMidnight(from).getTime()) / 86_400_000;
  if (days < 0 || days > 6) throw new BadRequestException("Consulte un máximo de 7 días, con la fecha final igual o posterior a la inicial.");
  return to;
}

class AgendaAttendanceRecordResponse {
  @ApiProperty({ type: String, format: "date-time" })
  registeredAt!: string;

  @ApiProperty({ type: String, nullable: true })
  registeredBy!: string | null;

  @ApiProperty({ enum: ["qr", "manual", "correction"] })
  source!: "qr" | "manual" | "correction";
}

class AgendaAttendanceResponse {
  @ApiPropertyOptional({ type: AgendaAttendanceRecordResponse, nullable: true })
  attendanceRecord?: AgendaAttendanceRecordResponse | null;

  @ApiProperty()
  activityMaximum!: number;

  @ApiProperty()
  canCheckIn!: boolean;

  @ApiProperty({ type: [Number], nullable: true, required: false })
  attendancePlaces?: number[] | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true, required: false })
  entryAt?: string | null;

  @ApiProperty()
  canCorrectAttendance!: boolean;
  @ApiProperty({ type: Number, nullable: true })
  actualAttendees!: number | null;

  @ApiProperty()
  minimumAttendees!: number;

  @ApiPropertyOptional({ type: Number, nullable: true })
  groupAttendees?: number | null;

  @ApiProperty()
  maximumAttendees!: number;

  @ApiProperty()
  canRecordAttendance!: boolean;

  @ApiProperty()
  canDecidePractice!: boolean;

  @ApiProperty()
  closedWithoutDecision!: boolean;
}

class AgendaReservationResponse extends OmitType(OwnReservationResponse, ["cancellationDeadlinePassed", "rescheduleDeadlinePassed"]) {
  @ApiProperty()
  activityId!: string;

  @ApiProperty()
  responsibleName!: string;

  @ApiProperty()
  responsibleId!: string;

  @ApiProperty({ type: Number, nullable: true })
  actualAttendees!: number | null;

  @ApiProperty()
  canConfirmNoShow!: boolean;

  @ApiProperty({ type: AgendaAttendanceResponse, nullable: true })
  attendance!: AgendaAttendanceResponse | null;

  @ApiProperty({ description: "The responsible user has an active follow-up note." })
  hasFollowUpNote!: boolean;

  @ApiProperty()
  hasFollowUpHistory!: boolean;
}

class AdministrativeCancellationBody {
  @ApiProperty({ minimum: 0 })
  @IsInt({ message: "La revisión de la reserva debe ser un número entero." })
  @Min(0, { message: "La revisión de la reserva no es válida." })
  expectedRevision!: number;

  @ApiProperty({ minLength: 1, maxLength: 500 })
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString({ message: "Escriba el motivo de la cancelación." })
  @Length(1, 500, { message: "Escriba un motivo de cancelación de hasta 500 caracteres." })
  reason!: string;
}

class AdministrativeCancellationResponse {
  @ApiProperty({ example: "123" })
  id!: string;

  @ApiProperty({ enum: ["cancelled_by_lab"] })
  status!: string;

  @ApiProperty({ type: String, format: "date-time" })
  cancelledAt!: Date;

  @ApiProperty()
  reason!: string;
}

@ApiTags("Laboratory agenda")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("laboratories/:laboratoryId")
export class AgendaController {
  constructor(private readonly reservations: ReservationService) {}

  @Get("agenda")
  @ApiOkResponse({ type: [AgendaReservationResponse] })
  agenda(@Param("laboratoryId") laboratoryId: string, @Query() query: AgendaQuery, @Req() request: InstitutionalRequest) {
    validateIds(laboratoryId);
    bogotaMidnight(query.date);
    const to = agendaRange(query.date, query.to);
    return this.reservations.agenda(laboratoryId, request.actor, query.date, to);
  }

  @Get("agenda/context")
  @ApiOkResponse({ description: "Occupancy per slot window and active blocks for the date range." })
  agendaContext(@Param("laboratoryId") laboratoryId: string, @Query() query: AgendaContextQuery, @Req() request: InstitutionalRequest) {
    validateIds(laboratoryId);
    bogotaMidnight(query.from);
    const to = agendaRange(query.from, query.to);
    return this.reservations.agendaContext(laboratoryId, request.actor, query.from, query.to);
  }

  @Post("reservations/:reservationId/administrative-cancellations")
  @HttpCode(200)
  @ApiOkResponse({ type: AdministrativeCancellationResponse })
  cancel(@Param("laboratoryId") laboratoryId: string, @Param("reservationId") id: string,
    @Body() body: AdministrativeCancellationBody, @Req() request: InstitutionalRequest) {
    validateIds(laboratoryId, id);
    return this.reservations.cancelAdministratively(laboratoryId, id, request.actor, body.expectedRevision, body.reason);
  }
}
