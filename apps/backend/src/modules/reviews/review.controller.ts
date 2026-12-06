import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiProperty, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsIn, IsString, MaxLength, ValidateIf } from "class-validator";
import { isDatabaseIdentifier } from "../../infrastructure/database/database-identifier";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../identity/transport/student-access.guard";
import type { ReviewDecision } from "./review.repository";
import { ReviewService } from "./review.service";

class DecisionBody {
  @ApiProperty({ enum: ["approve", "reject"] })
  @IsIn(["approve", "reject"], { message: "Seleccione una decisión válida." })
  decision!: ReviewDecision;

  @ApiPropertyOptional({ maxLength: 1000 })
  @ValidateIf((body: DecisionBody) => body.decision === "reject" || body.reason !== undefined)
  @IsString({ message: "Ingrese el motivo del rechazo." })
  @MaxLength(1000, { message: "El motivo debe tener máximo 1.000 caracteres." })
  reason?: string;
}

function validateIds(...ids: string[]) {
  if (!ids.every(isDatabaseIdentifier)) throw new BadRequestException("Seleccione un laboratorio y una solicitud válidos.");
}

@ApiTags("Reviews")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller()
export class ReviewController {
  constructor(private readonly reviews: ReviewService) {}

  @Get("me/review-laboratories")
  laboratories(@Req() request: InstitutionalRequest) {
    return this.reviews.laboratories(request.actor);
  }

  @Get("laboratories/:laboratoryId/reviews")
  list(@Req() request: InstitutionalRequest, @Param("laboratoryId") lab: string, @Query("status") status = "pending") {
    validateIds(lab);
    if (!["pending", "resolved"].includes(status)) throw new BadRequestException("Seleccione un estado válido.");
    return this.reviews.read(request.actor, lab, { status });
  }

  @Get("laboratories/:laboratoryId/reviews/:reviewId")
  detail(@Req() request: InstitutionalRequest, @Param("laboratoryId") lab: string, @Param("reviewId") id: string) {
    validateIds(lab, id);
    return this.reviews.read(request.actor, lab, { id });
  }

  @Post("laboratories/:laboratoryId/reviews/:reviewId/decisions")
  @HttpCode(200)
  decide(@Req() request: InstitutionalRequest, @Param("laboratoryId") lab: string, @Param("reviewId") id: string,
    @Body() body: DecisionBody) {
    validateIds(lab, id);
    const reason = body.decision === "reject" ? body.reason?.trim() : null;
    if (body.decision === "reject" && !reason) throw new BadRequestException("Ingrese el motivo del rechazo.");
    return this.reviews.decide(request.actor, lab, id, body.decision, reason ?? null);
  }
}
