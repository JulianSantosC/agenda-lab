import { BadRequestException, Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiConflictResponse, ApiCookieAuth, ApiHeader, ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsIn, Matches, ValidateIf } from "class-validator";
import { databaseIdentifierPattern } from "../../../infrastructure/database/database-identifier";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { AvailableSlotResponse, bogotaMidnight, datePattern } from "../../scheduling/transport/availability.controller";
import { ReservationService } from "../domain/reservation.service";
import { reschedulingCauses, type ReschedulingCause } from "../persistence/reservation.repository";
import { operationIdPipe, ReservationEvaluationResponse, validateIds } from "./reservation.controller";

const dateTime = { type: String, format: "date-time" };
const timing = { enum: ["on_time", "late"] };

class ReschedulingRange {
  @ApiProperty({ format: "date" })
  @Matches(datePattern, { message: "Ingrese una fecha inicial en el formato AAAA-MM-DD." })
  from!: string;

  @ApiProperty({ format: "date", description: "Exclusive date in America/Bogota." })
  @Matches(datePattern, { message: "Ingrese una fecha final en el formato AAAA-MM-DD." })
  to!: string;
}

class ReschedulingAvailability {
  @ApiProperty({ type: [AvailableSlotResponse] })
  slots!: AvailableSlotResponse[];
}

class TargetSlot {
  @ApiProperty({ example: "10" })
  @Matches(databaseIdentifierPattern, { message: "Seleccione una franja válida." })
  timeSlotId!: string;

  @ApiPropertyOptional({ enum: reschedulingCauses, description: "Required for laboratory administrators." })
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(reschedulingCauses, { message: "Seleccione una causa de reprogramación válida." })
  cause?: ReschedulingCause;
}

class ConfirmRescheduling extends TargetSlot {
  @ApiProperty()
  @Matches(/^[a-f0-9]{64}$/, { message: "Vuelva a consultar la franja antes de confirmar." })
  previewToken!: string;
}

class PreviousSlot {
  @ApiProperty(dateTime)
  startsAt!: Date;

  @ApiProperty(dateTime)
  endsAt!: Date;
}

class ReschedulingPreview {
  @ApiProperty({ type: PreviousSlot })
  previous!: PreviousSlot;

  @ApiProperty({ type: ReservationEvaluationResponse })
  summary!: ReservationEvaluationResponse;

  @ApiProperty(dateTime)
  rescheduleDeadline!: Date;

  @ApiProperty(timing)
  rescheduleType!: string;

  @ApiPropertyOptional({ enum: reschedulingCauses })
  cause?: ReschedulingCause;

  @ApiProperty()
  previewToken!: string;
}

class ReschedulingReceipt extends ReservationEvaluationResponse {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  revision!: number;

  @ApiProperty({ type: String, nullable: true })
  reference!: string | null;

  @ApiProperty({ enum: ["confirmed", "pending_approval"] })
  status!: string;

  @ApiProperty(timing)
  rescheduleType!: string;

  @ApiPropertyOptional({ enum: reschedulingCauses })
  cause?: ReschedulingCause;

  @ApiProperty({ ...dateTime, nullable: true })
  approvalExpiresAt!: Date | null;
}

@ApiTags("Reservations")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("laboratories/:laboratoryId/reservations/:reservationId/reschedulings")
export class ReschedulingController {
  constructor(private readonly reservations: ReservationService) {}

  @Get("availability")
  @ApiOkResponse({ type: ReschedulingAvailability })
  availability(@Param("laboratoryId") lab: string, @Param("reservationId") id: string,
    @Query() query: ReschedulingRange, @Req() request: InstitutionalRequest) {
    validateIds(lab, id);
    const from = bogotaMidnight(query.from);
    const to = bogotaMidnight(query.to);
    if (from >= to || to.getTime() - from.getTime() > 31 * 86_400_000) {
      throw new BadRequestException("Seleccione un rango de consulta de 1 a 31 días.");
    }
    return this.reservations.reschedulingAvailability(lab, id, request.actor, from, to);
  }

  @Post("preview")
  @HttpCode(200)
  @ApiOkResponse({ type: ReschedulingPreview })
  preview(@Param("laboratoryId") lab: string, @Param("reservationId") id: string,
    @Body() body: TargetSlot, @Req() request: InstitutionalRequest) {
    validateIds(lab, id, body.timeSlotId);
    return this.reservations.previewRescheduling(lab, id, request.actor, body.timeSlotId, body.cause);
  }

  @Post()
  @HttpCode(200)
  @ApiHeader({ name: "Idempotency-Key", required: true, schema: { type: "string", format: "uuid" } })
  @ApiOkResponse({ type: ReschedulingReceipt })
  @ApiConflictResponse({ description: "The source, destination or preview is no longer valid." })
  async confirm(@Param("laboratoryId") lab: string, @Param("reservationId") id: string,
    @Body() body: ConfirmRescheduling, @Headers("idempotency-key") key: string, @Req() request: InstitutionalRequest) {
    validateIds(lab, id, body.timeSlotId);
    const operationId = await operationIdPipe.transform(key, { type: "custom" });
    return this.reservations.reschedule(lab, id, request.actor, body.timeSlotId, operationId, body.previewToken, body.cause);
  }

  @Get("by-operation/:operationId")
  @ApiOkResponse({ type: ReschedulingReceipt })
  recover(@Param("laboratoryId") lab: string, @Param("reservationId") id: string,
    @Param("operationId", operationIdPipe) operationId: string, @Req() request: InstitutionalRequest) {
    validateIds(lab, id);
    return this.reservations.recoverRescheduling(lab, id, request.actor, operationId);
  }
}
