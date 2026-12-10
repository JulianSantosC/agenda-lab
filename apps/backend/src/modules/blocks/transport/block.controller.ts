import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Post, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiProperty, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsOptional, IsString, Length, Matches } from "class-validator";
import { isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { CreateBlockUseCase } from "../domain/use-cases/create-block.use-case";
import { ListBlocksUseCase } from "../domain/use-cases/list-blocks.use-case";
import { RemoveBlockUseCase } from "../domain/use-cases/remove-block.use-case";

// A date and time with an explicit UTC offset, for example 2026-12-10T08:00:00-05:00.
const dateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

class BlockBody {
  @ApiPropertyOptional({ nullable: true, description: "Activity to block. Empty blocks the whole laboratory." })
  @IsOptional()
  @Matches(/^[1-9]\d{0,18}$/, { message: "Seleccione una actividad válida." })
  activityId?: string | null;

  @ApiProperty({ example: "2026-12-10T08:00:00-05:00" })
  @Matches(dateTimePattern, { message: "Ingrese una fecha y hora de inicio válidas." })
  startsAt!: string;

  @ApiProperty({ example: "2026-12-10T12:00:00-05:00" })
  @Matches(dateTimePattern, { message: "Ingrese una fecha y hora de fin válidas." })
  endsAt!: string;

  @ApiProperty({ minLength: 1, maxLength: 500 })
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString({ message: "Escriba el motivo del bloqueo." })
  @Length(1, 500, { message: "Escriba un motivo de hasta 500 caracteres." })
  reason!: string;

  @ApiPropertyOptional({ description: "Confirms the cancellation of the reservations inside the range." })
  @IsOptional()
  @IsBoolean({ message: "La confirmación no es válida." })
  confirmCancellations?: boolean;
}

function parseDate(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new BadRequestException("Ingrese fechas y horas válidas.");
  return date;
}

function validateIds(...ids: string[]) {
  if (!ids.every(isDatabaseIdentifier)) throw new BadRequestException("Seleccione un laboratorio y un bloqueo válidos.");
}

@ApiTags("Laboratory blocks")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("laboratories/:laboratoryId/blocks")
export class BlockController {
  constructor(
    private readonly listBlocks: ListBlocksUseCase,
    private readonly createBlock: CreateBlockUseCase,
    private readonly removeBlock: RemoveBlockUseCase,
  ) {}

  @Get()
  list(@Param("laboratoryId") laboratoryId: string, @Req() request: InstitutionalRequest) {
    validateIds(laboratoryId);
    return this.listBlocks.execute(request.actor, laboratoryId);
  }

  @Post()
  create(@Param("laboratoryId") laboratoryId: string, @Body() body: BlockBody, @Req() request: InstitutionalRequest) {
    validateIds(laboratoryId);
    return this.createBlock.execute(request.actor, laboratoryId, {
      activityId: body.activityId ?? null,
      startsAt: parseDate(body.startsAt),
      endsAt: parseDate(body.endsAt),
      reason: body.reason,
      confirmCancellations: body.confirmCancellations === true,
    });
  }

  @Delete(":blockId")
  @HttpCode(200)
  remove(@Param("laboratoryId") laboratoryId: string, @Param("blockId") blockId: string, @Req() request: InstitutionalRequest) {
    validateIds(laboratoryId, blockId);
    return this.removeBlock.execute(request.actor, laboratoryId, blockId);
  }
}
