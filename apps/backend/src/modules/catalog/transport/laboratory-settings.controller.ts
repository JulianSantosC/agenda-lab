import { Body, Controller, Get, Param, Patch, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOkResponse, ApiProperty, ApiTags } from "@nestjs/swagger";
import { IsInt, Max, Min } from "class-validator";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { validateIds } from "../../reservations/transport/reservation.controller";
import { LaboratorySettingsService } from "../domain/laboratory-settings.service";

class DailyReservationLimit {
  @ApiProperty({ minimum: 1, maximum: 32767, example: 2 })
  @IsInt({ message: "Ingrese un número entero para el límite diario." })
  @Min(1, { message: "El límite diario debe ser de al menos una reserva." })
  @Max(32767, { message: "El límite diario debe ser de 32.767 reservas o menos." })
  dailyReservationLimit!: number;
}

@ApiTags("Laboratory settings")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("laboratories/:laboratoryId/daily-reservation-limit")
export class LaboratorySettingsController {
  constructor(private readonly settings: LaboratorySettingsService) {}

  @Get()
  @ApiOkResponse({ type: DailyReservationLimit })
  read(@Param("laboratoryId") id: string, @Req() request: InstitutionalRequest) {
    validateIds(id);
    return this.settings.dailyLimit(id, request.actor);
  }

  @Patch()
  @ApiOkResponse({ type: DailyReservationLimit })
  update(@Param("laboratoryId") id: string, @Req() request: InstitutionalRequest, @Body() body: DailyReservationLimit) {
    validateIds(id);
    return this.settings.dailyLimit(id, request.actor, body.dailyReservationLimit);
  }
}
