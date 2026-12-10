import { Body, Controller, HttpCode, Param, Post, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiProperty, ApiTags } from "@nestjs/swagger";
import { IsString, MaxLength } from "class-validator";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { validateIds } from "../../reservations/transport/reservation.controller";
import { AttendanceService } from "../domain/attendance.service";

class EntryBody {
  @ApiProperty({ maxLength: 512 })
  @IsString({ message: "Ingrese el código QR de la reserva." })
  @MaxLength(512, { message: "El código de ingreso no es válido." })
  token!: string;
}

@ApiTags("Attendance")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("laboratories/:laboratoryId/attendance/entries")
export class EntryController {
  constructor(private readonly attendance: AttendanceService) {}

  @Post()
  @HttpCode(200)
  validate(@Param("laboratoryId") laboratoryId: string, @Body() input: EntryBody, @Req() request: InstitutionalRequest) {
    validateIds(laboratoryId);
    return this.attendance.validateEntry(laboratoryId, request.actor, input.token);
  }
}
