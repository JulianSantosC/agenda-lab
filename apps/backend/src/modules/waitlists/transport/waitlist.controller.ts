import { Body, Controller, Get, Headers, HttpCode, Param, Post, Req, Res, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiCreatedResponse, ApiHeader, ApiOkResponse, ApiProperty, ApiTags } from "@nestjs/swagger";
import { IsBoolean, IsIn, IsInt, Matches, Max, Min } from "class-validator";
import { databaseIdentifierPattern } from "../../../infrastructure/database/database-identifier";
import { type InstitutionalRequest, StudentAccessGuard } from "../../identity/transport/student-access.guard";
import { operationIdPipe, validateIds } from "../../reservations/transport/reservation.controller";
import { waitlistTypes, type WaitlistType } from "../../scheduling/domain/availability.service";
import { WaitlistService } from "../domain/waitlist.service";
import { waitlistStatuses, type WaitlistEntry, type WaitlistInput } from "../persistence/waitlist.repository";

class JoinWaitlistBody implements WaitlistInput {
  @ApiProperty({ example: "1" })
  @Matches(databaseIdentifierPattern, { message: "Seleccione una actividad válida." })
  activityId!: string;

  @ApiProperty({ example: "1" })
  @Matches(databaseIdentifierPattern, { message: "Seleccione una franja válida." })
  timeSlotId!: string;

  @ApiProperty({ minimum: 1, maximum: 32767 })
  @IsInt({ message: "Ingrese un número entero de asistentes." })
  @Min(1, { message: "Ingrese al menos un asistente." })
  @Max(32767, { message: "Ingrese un número válido de asistentes." })
  attendees!: number;

  @ApiProperty({ enum: waitlistTypes })
  @IsIn(waitlistTypes, { message: "Seleccione un motivo de lista de espera válido." })
  type!: WaitlistType;

  @ApiProperty()
  @IsBoolean({ message: "Indique si acepta otra franja." })
  acceptsOtherSlot!: boolean;
}

class WaitlistAssignmentResponse {
  @ApiProperty() reservationId!: string;
  @ApiProperty() timeSlotId!: string;
  @ApiProperty({ format: "date-time" }) startsAt!: string;
  @ApiProperty({ format: "date-time" }) endsAt!: string;
  @ApiProperty() status!: string;
}

class WaitlistResponse implements WaitlistEntry {
  @ApiProperty() id!: string;
  @ApiProperty() laboratoryId!: string;
  @ApiProperty() laboratoryName!: string;
  @ApiProperty() activityId!: string;
  @ApiProperty() activityName!: string;
  @ApiProperty() timeSlotId!: string;
  @ApiProperty({ type: Number, nullable: true }) attendees!: number | null;
  @ApiProperty({ type: String, format: "date-time" }) startsAt!: Date;
  @ApiProperty({ type: String, format: "date-time" }) endsAt!: Date;
  @ApiProperty({ type: String, format: "date-time" }) requestedAt!: Date;
  @ApiProperty({ enum: waitlistTypes }) type!: WaitlistType;
  @ApiProperty({ enum: waitlistTypes }) requestedType!: WaitlistType;
  @ApiProperty() acceptsOtherSlot!: boolean;
  @ApiProperty({ enum: waitlistStatuses }) status!: WaitlistEntry["status"];
  @ApiProperty({ type: Number, minimum: 1, nullable: true }) position!: number | null;
  @ApiProperty({ type: WaitlistAssignmentResponse, nullable: true }) assignment!: WaitlistEntry["assignment"];
  @ApiProperty({ type: String, nullable: true }) outcomeReason!: string | null;
}

@ApiTags("Waitlists")
@ApiCookieAuth()
@UseGuards(StudentAccessGuard)
@Controller()
export class WaitlistController {
  constructor(private readonly waitlists: WaitlistService) {}

  @Post("laboratories/:laboratoryId/waitlist-entries")
  @ApiHeader({ name: "Idempotency-Key", required: true, schema: { type: "string", format: "uuid" } })
  @ApiCreatedResponse({ type: WaitlistResponse })
  @ApiOkResponse({ type: WaitlistResponse, description: "Existing entry for the same key and request." })
  async join(@Param("laboratoryId") lab: string, @Body() body: JoinWaitlistBody, @Req() request: InstitutionalRequest,
    @Headers("idempotency-key") key: string, @Res({ passthrough: true }) response: { status(code: number): void }) {
    validateIds(lab, body.activityId, body.timeSlotId);
    const id = await operationIdPipe.transform(key, { type: "custom" });
    const { entry, created } = await this.waitlists.join(lab, request.actor.userId, body, id);
    response.status(created ? 201 : 200);
    return entry;
  }

  @Get("me/waitlist-entries")
  @ApiOkResponse({ type: [WaitlistResponse] })
  list(@Req() request: InstitutionalRequest) {
    return this.waitlists.list(request.actor.userId);
  }

  @Post("laboratories/:laboratoryId/waitlist-entries/:entryId/withdrawals")
  @HttpCode(200)
  @ApiOkResponse({ type: WaitlistResponse })
  withdraw(@Param("laboratoryId") lab: string, @Param("entryId") id: string, @Req() request: InstitutionalRequest) {
    validateIds(lab, id);
    return this.waitlists.withdraw(lab, id, request.actor.userId);
  }
}
