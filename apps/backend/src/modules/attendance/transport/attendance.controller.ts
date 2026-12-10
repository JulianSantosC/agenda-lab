import { Body, Controller, HttpCode, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOkResponse, ApiProperty, ApiTags } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, Equals, IsArray, IsIn, IsInt, IsString, Length, Matches, Max, Min, ValidateIf } from "class-validator";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { validateIds } from "../../reservations/transport/reservation.controller";
import { AttendanceService } from "../domain/attendance.service";
import { type AttendanceCapture, type AttendanceChange, type AttendanceCorrection, type PracticeDecisionInput,
  type PracticeDecisionResult, practiceDecisionResults } from "../domain/practice-attendance";
import { PracticeDecisionResponse } from "./practice-decision.response";

class AttendanceChangeBody implements AttendanceChange {
  @ApiProperty({ minimum: 0 })
  @IsInt({ message: "La revisión de la reserva debe ser un número entero." })
  @Min(0, { message: "La revisión de la reserva no es válida." })
  expectedRevision!: number;

  @ApiProperty({ type: Number, nullable: true, minimum: 0, maximum: 32767 })
  @ValidateIf((body: AttendanceChange) => body.expectedActualAttendees !== null)
  @IsInt({ message: "El conteo anterior debe ser un número entero." })
  @Min(0, { message: "El conteo anterior no es válido." })
  @Max(32767, { message: "El conteo anterior no es válido." })
  expectedActualAttendees!: number | null;
}

class AttendanceBody extends AttendanceChangeBody implements AttendanceCapture {
  @ApiProperty({ minimum: 0, maximum: 32767 })
  @IsInt({ message: "Ingrese un número entero de asistentes." })
  @Min(0, { message: "Ingrese cero o más asistentes." })
  @Max(32767, { message: "Ingrese una cantidad de asistentes válida." })
  actualAttendees!: number;

  @ApiProperty({ type: [Number], required: false })
  @ValidateIf((body: AttendanceCapture) => body.attendancePlaces !== undefined)
  @IsArray({ message: "Seleccione los cupos que asistieron." })
  @ArrayUnique({ message: "Seleccione cada cupo una sola vez." })
  @ArrayMaxSize(32767, { message: "Seleccione una cantidad válida de cupos." })
  @IsInt({ each: true, message: "Seleccione cupos válidos." })
  attendancePlaces?: number[];
}

class CheckInBody extends AttendanceBody {
  @ApiProperty({ required: false })
  @ValidateIf((body: CheckInBody) => body.entryAttemptId !== undefined)
  @Matches(/^[1-9]\d{0,18}$/, { message: "El intento de validación no es válido." })
  entryAttemptId?: string;
}

class AttendanceCorrectionBody extends AttendanceBody implements AttendanceCorrection {
  @ApiProperty({ type: [Number], nullable: true })
  @ValidateIf((body: AttendanceCorrection) => body.expectedAttendancePlaces !== null)
  @IsArray({ message: "Vuelva a cargar los cupos de asistencia." })
  @ArrayMaxSize(32767, { message: "Vuelva a cargar los cupos de asistencia." })
  @IsInt({ each: true, message: "Vuelva a cargar los cupos de asistencia." })
  expectedAttendancePlaces!: number[] | null;

  @ApiProperty({ minLength: 1, maxLength: 500 })
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString({ message: "Ingrese el motivo de la corrección." })
  @Length(1, 500, { message: "Ingrese un motivo de hasta 500 caracteres." })
  reason!: string;
}

class PracticeDecisionBody extends AttendanceChangeBody implements PracticeDecisionInput {
  @ApiProperty({ minimum: 1, maximum: 32767 })
  @IsInt({ message: "El mínimo de asistentes debe ser un número entero." })
  @Min(1, { message: "El mínimo de asistentes no es válido." })
  @Max(32767, { message: "El mínimo de asistentes no es válido." })
  expectedMinimumAttendees!: number;

  @ApiProperty({ enum: practiceDecisionResults })
  @IsIn(practiceDecisionResults, { message: "Seleccione si la práctica se realiza." })
  result!: PracticeDecisionResult;

  @ApiProperty({ minLength: 1, maxLength: 500 })
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString({ message: "Escriba el motivo de la decisión." })
  @Length(1, 500, { message: "Escriba un motivo de decisión de hasta 500 caracteres." })
  reason!: string;
}

class AttendanceResponse {
  @ApiProperty()
  actualAttendees!: number;

  @ApiProperty()
  minimumAttendees!: number;

  @ApiProperty({ type: Number, required: false })
  groupAttendees?: number;
}

class NoShowBody extends AttendanceChangeBody {
  @ApiProperty({ type: Boolean, enum: [true] })
  @Equals(true, { message: "Confirme que verificó los registros de asistencia y el respaldo manual." })
  attendanceChecked!: true;
}

class NoShowResponse {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: ["no_show"] })
  status!: "no_show";

  @ApiProperty({ type: String, format: "date-time" })
  confirmedAt!: Date;
}

@ApiTags("Attendance")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("laboratories/:laboratoryId/reservations/:reservationId")
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Post("attendance")
  @HttpCode(200)
  @ApiOkResponse({ type: AttendanceResponse })
  capture(@Param("laboratoryId") lab: string, @Param("reservationId") id: string, @Body() body: AttendanceBody,
    @Req() request: InstitutionalRequest) {
    validateIds(lab, id);
    return this.attendance.capture(lab, id, request.actor, body);
  }

  @Post("attendance/check-in")
  @HttpCode(200)
  @ApiOkResponse({ type: AttendanceResponse })
  checkIn(@Param("laboratoryId") lab: string, @Param("reservationId") id: string, @Body() body: CheckInBody,
    @Req() request: InstitutionalRequest) {
    validateIds(lab, id);
    if (body.entryAttemptId) validateIds(body.entryAttemptId);
    return this.attendance.checkIn(lab, id, request.actor, body, body.entryAttemptId);
  }

  @Patch("attendance")
  @ApiOkResponse({ type: AttendanceResponse })
  correct(@Param("laboratoryId") lab: string, @Param("reservationId") id: string, @Body() body: AttendanceCorrectionBody,
    @Req() request: InstitutionalRequest) {
    validateIds(lab, id);
    return this.attendance.correct(lab, id, request.actor, body);
  }

  @Post("practice-decisions")
  @HttpCode(200)
  @ApiOkResponse({ type: PracticeDecisionResponse })
  decide(@Param("laboratoryId") lab: string, @Param("reservationId") id: string, @Body() body: PracticeDecisionBody,
    @Req() request: InstitutionalRequest) {
    validateIds(lab, id);
    return this.attendance.decide(lab, id, request.actor, body);
  }

  @Post("no-show-confirmations")
  @HttpCode(200)
  @ApiOkResponse({ type: NoShowResponse })
  confirmNoShow(@Param("laboratoryId") lab: string, @Param("reservationId") id: string, @Body() body: NoShowBody,
    @Req() request: InstitutionalRequest) {
    validateIds(lab, id);
    return this.attendance.confirmNoShow(lab, id, request.actor, body);
  }
}
