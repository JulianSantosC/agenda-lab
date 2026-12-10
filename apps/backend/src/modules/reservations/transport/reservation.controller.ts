import { BadRequestException, Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from "@nestjs/common";
import {
  ApiConflictResponse, ApiCookieAuth, ApiCreatedResponse, ApiHeader, ApiOkResponse, ApiParam, ApiProperty, ApiPropertyOptional, ApiTags, OmitType,
} from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { toDataURL } from "qrcode";
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import { databaseIdentifierPattern, isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { PracticeDecisionResponse } from "../../attendance/transport/practice-decision.response";
import {
  BookingAccessGuard, InstitutionalAccessGuard, type InstitutionalRequest,
} from "../../identity/transport/student-access.guard";
import { ReservationService } from "../domain/reservation.service";
import { cancellationTypes, type CancellationType } from "../persistence/reservation.repository";

class ReservationCredentialResponse {
  @ApiProperty() image!: string;
  @ApiProperty({ type: String, nullable: true }) reference!: string | null;
  @ApiProperty({ type: String, format: "date-time" }) endsAt!: Date;
}

class ReservationBody {
  @ApiProperty({ example: "1" })
  @Matches(databaseIdentifierPattern, { message: "Seleccione una actividad válida." })
  activityId!: string;

  @ApiProperty({ example: "10" })
  @Matches(databaseIdentifierPattern, { message: "Seleccione una franja válida." })
  timeSlotId!: string;

  @ApiProperty({ minimum: 1, maximum: 32767, example: 3 })
  @IsInt({ message: "Ingrese un número entero de asistentes." })
  @Min(1, { message: "Ingrese al menos un asistente." })
  @Max(32767, { message: "Ingrese una cantidad de asistentes válida." })
  attendees!: number;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 160, description: "Required for instructor group bookings." })
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsOptional()
  @IsString({ message: "Ingrese el curso o grupo en texto." })
  @MaxLength(160, { message: "Ingrese un curso o grupo de hasta 160 caracteres." })
  courseGroup?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(databaseIdentifierPattern, { message: "Seleccione una franja de capacitación válida." })
  trainingSlotId?: string;
}

const dateTime = { type: String, format: "date-time" };

class CancellationBody {
  @ApiProperty({ enum: cancellationTypes })
  @IsIn(cancellationTypes, { message: "Confirme un tipo de cancelación válido." })
  expectedCancellationType!: CancellationType;

  @ApiProperty({ required: false, minimum: 0 })
  @IsOptional()
  @IsInt({ message: "La revisión de la reserva debe ser un número entero." })
  @Min(0, { message: "La revisión de la reserva no es válida." })
  expectedRevision?: number;
}

class CancellationPreviewResponse {
  @ApiPropertyOptional()
  training?: boolean;
  @ApiProperty()
  revision!: number;

  @ApiProperty({ enum: cancellationTypes })
  cancellationType!: CancellationType;

  @ApiProperty(dateTime)
  cancellationDeadline!: Date;
}

class CancellationResponse {
  @ApiProperty({ example: "123" })
  id!: string;

  @ApiProperty({ enum: ["cancelled_by_user"] })
  status!: "cancelled_by_user";

  @ApiProperty({ enum: cancellationTypes })
  cancellationType!: CancellationType;

  @ApiProperty(dateTime)
  cancelledAt!: Date;
}

export class ReservationEvaluationResponse extends ReservationBody {
  @ApiProperty()
  laboratoryName!: string;

  @ApiProperty()
  activityName!: string;

  @ApiProperty(dateTime)
  startsAt!: Date;

  @ApiProperty(dateTime)
  endsAt!: Date;

  @ApiProperty(dateTime)
  cancellationDeadline!: Date;

  @ApiProperty(dateTime)
  rescheduleDeadline!: Date;

  @ApiProperty({ enum: ["admin_approval", "instructor_endorsement"], isArray: true })
  reviews!: string[];

  @ApiPropertyOptional()
  trainingPending?: boolean;

  @ApiPropertyOptional({ description: "The authenticated user's follow-up requires an administrator decision." })
  requiresFollowUpReview?: boolean;
}

class ReservationReceiptResponse extends OmitType(ReservationEvaluationResponse, [
  "attendees", "cancellationDeadline", "rescheduleDeadline",
]) {
  @ApiProperty({ example: "123" })
  id!: string;

  @ApiProperty({ type: Number, nullable: true })
  attendees!: number | null;

  @ApiProperty({ ...dateTime, nullable: true })
  cancellationDeadline!: Date | null;

  @ApiProperty({ ...dateTime, nullable: true })
  rescheduleDeadline!: Date | null;

  @ApiProperty({ type: String, nullable: true })
  reference!: string | null;

  @ApiProperty({ example: "confirmed" })
  status!: string;

  @ApiProperty(dateTime)
  requestedAt!: Date;

  @ApiProperty({ ...dateTime, nullable: true })
  confirmedAt!: Date | null;

  @ApiProperty({ ...dateTime, nullable: true })
  approvalExpiresAt!: Date | null;

  @ApiProperty({ type: String, nullable: true })
  outcomeReason!: string | null;

  @ApiPropertyOptional({ type: PracticeDecisionResponse, nullable: true })
  practiceDecision?: PracticeDecisionResponse | null;
}

export function validateIds(...ids: string[]) {
  if (!ids.every(isDatabaseIdentifier)) throw new BadRequestException("Seleccione un laboratorio, actividad o franja válidos.");
}

export const operationIdPipe = new ParseUUIDPipe({
  version: "4", exceptionFactory: () => new BadRequestException("La clave de operación de la reserva no es válida."),
});

@ApiTags("Reservations")
@ApiCookieAuth()
@ApiParam({ name: "laboratoryId", example: "1" })
@Controller("laboratories/:laboratoryId/reservations")
export class ReservationController {
  constructor(private readonly reservations: ReservationService) {}

  @Get("eligible-training")
  @UseGuards(BookingAccessGuard)
  eligibleTraining(@Param("laboratoryId") lab: string, @Query("activityId") activity: string,
    @Query("timeSlotId") slot: string, @Req() request: InstitutionalRequest) {
    validateIds(lab, activity, slot);
    return this.reservations.trainingOptions(lab, request.actor, activity, slot);
  }

  @Post("evaluations")
  @HttpCode(200)
  @ApiOkResponse({ type: ReservationEvaluationResponse, description: "Current evaluation. Capacity is checked again at creation." })
  @ApiConflictResponse({ description: "The requested reservation is currently incompatible with the booking rules." })
  @UseGuards(BookingAccessGuard)
  evaluate(@Param("laboratoryId") laboratoryId: string, @Body() body: ReservationBody, @Req() request: InstitutionalRequest) {
    validateIds(laboratoryId, body.activityId, body.timeSlotId);
    return this.reservations.evaluate(laboratoryId, request.actor, body);
  }

  @Post()
  @UseGuards(BookingAccessGuard)
  @ApiHeader({ name: "Idempotency-Key", required: true, schema: { type: "string", format: "uuid" } })
  @ApiCreatedResponse({ type: ReservationReceiptResponse })
  @ApiOkResponse({ type: ReservationReceiptResponse, description: "Existing result for the same key and request." })
  @ApiConflictResponse({ description: "The reservation is unavailable or the key was already used with different data." })
  async create(@Param("laboratoryId") laboratoryId: string, @Body() body: ReservationBody, @Req() request: InstitutionalRequest,
    @Headers("idempotency-key") key: string, @Res({ passthrough: true }) response: { status(code: number): void }) {
    validateIds(laboratoryId, body.activityId, body.timeSlotId);
    const operationId = await operationIdPipe.transform(key, { type: "custom" });
    const { receipt, created } = await this.reservations.create(laboratoryId, request.actor, body, operationId);
    response.status(created ? 201 : 200);
    return receipt;
  }

  @Get("by-operation/:operationId")
  @UseGuards(BookingAccessGuard)
  @ApiParam({ name: "operationId", schema: { type: "string", format: "uuid" } })
  @ApiOkResponse({ type: ReservationReceiptResponse })
  recover(@Param("laboratoryId") laboratoryId: string, @Param("operationId", operationIdPipe) operationId: string,
    @Req() request: InstitutionalRequest) {
    validateIds(laboratoryId);
    return this.reservations.get(laboratoryId, request.actor, { operationId });
  }

  @Get(":reservationId")
  @UseGuards(InstitutionalAccessGuard)
  @ApiParam({ name: "reservationId", example: "123" })
  @ApiOkResponse({ type: ReservationReceiptResponse })
  get(@Param("laboratoryId") laboratoryId: string, @Param("reservationId") id: string, @Req() request: InstitutionalRequest) {
    validateIds(laboratoryId, id);
    return this.reservations.get(laboratoryId, request.actor, { id });
  }

  @Get(":reservationId/qr-credential")
  @UseGuards(InstitutionalAccessGuard)
  @ApiOkResponse({ type: ReservationCredentialResponse })
  async credential(@Param("laboratoryId") laboratoryId: string, @Param("reservationId") id: string, @Req() request: InstitutionalRequest) {
    validateIds(laboratoryId, id);
    const { token, reference, endsAt } = await this.reservations.credential(laboratoryId, id, request.actor.userId);
    return { image: await toDataURL(token, { width: 280, margin: 4, errorCorrectionLevel: "M" }), reference, endsAt };
  }

  @Get(":reservationId/cancellations/preview")
  @UseGuards(BookingAccessGuard)
  @ApiParam({ name: "reservationId", example: "123" })
  @ApiOkResponse({ type: CancellationPreviewResponse })
  @ApiConflictResponse({ description: "The reservation can no longer be cancelled." })
  previewCancellation(@Param("laboratoryId") laboratoryId: string, @Param("reservationId") id: string,
    @Req() request: InstitutionalRequest) {
    validateIds(laboratoryId, id);
    return this.reservations.previewCancellation(laboratoryId, id, request.actor);
  }

  @Post(":reservationId/cancellations")
  @HttpCode(200)
  @UseGuards(BookingAccessGuard)
  @ApiParam({ name: "reservationId", example: "123" })
  @ApiOkResponse({ type: CancellationResponse })
  @ApiConflictResponse({ description: "The reservation cannot be cancelled or the cancellation type changed. A type change returns code, cancellationType and cancellationDeadline." })
  cancel(@Param("laboratoryId") laboratoryId: string, @Param("reservationId") id: string,
    @Body() body: CancellationBody, @Req() request: InstitutionalRequest) {
    validateIds(laboratoryId, id);
    return this.reservations.cancel(laboratoryId, id, request.actor, body.expectedCancellationType, body.expectedRevision);
  }
}
