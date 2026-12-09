import { BadRequestException, Controller, Get, Param, Query, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOkResponse, ApiProperty, ApiQuery, ApiTags } from "@nestjs/swagger";
import { isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { BookingAccessGuard, InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { FollowUpService } from "../domain/follow-up.service";
import { infractionTypes } from "../persistence/follow-up.repository";

class FollowUpOriginResponse {
  @ApiProperty({ enum: infractionTypes })
  type!: (typeof infractionTypes)[number];

  @ApiProperty()
  reservationId!: string;

  @ApiProperty({ type: String, nullable: true })
  reservationReference!: string | null;

  @ApiProperty({ format: "date-time" })
  occurredAt!: string;
}

class FollowUpNoteResponse {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  laboratoryId!: string;

  @ApiProperty()
  laboratoryName!: string;

  @ApiProperty({ type: String, format: "date-time" })
  createdAt!: Date;

  @ApiProperty({ minimum: 0, maximum: 3 })
  remainingReviews!: number;

  @ApiProperty({ type: [FollowUpOriginResponse] })
  origins!: FollowUpOriginResponse[];
}

class ManagedFollowUpResponse {
  @ApiProperty({ type: FollowUpNoteResponse, nullable: true })
  note!: FollowUpNoteResponse | null;
}

@ApiTags("Follow-up")
@ApiCookieAuth()
@Controller()
export class FollowUpController {
  constructor(private readonly followUp: FollowUpService) {}

  @Get("me/follow-up")
  @UseGuards(BookingAccessGuard)
  @ApiOkResponse({ type: [FollowUpNoteResponse] })
  own(@Req() request: InstitutionalRequest) {
    return this.followUp.own(request.actor);
  }

  @Get("laboratories/:laboratoryId/users/:userId/follow-up")
  @UseGuards(InstitutionalAccessGuard)
  @ApiQuery({ name: "noteId", type: String, required: false, description: "The note associated with a review. Omit to read the current or most recent note." })
  @ApiOkResponse({ type: ManagedFollowUpResponse })
  managed(@Req() request: InstitutionalRequest, @Param("laboratoryId") laboratoryId: string, @Param("userId") userId: string,
    @Query("noteId") noteId?: string) {
    if (!isDatabaseIdentifier(laboratoryId) || !isDatabaseIdentifier(userId)) {
      throw new BadRequestException("Seleccione un laboratorio y una persona válidos.");
    }
    if (noteId !== undefined && !isDatabaseIdentifier(noteId)) {
      throw new BadRequestException("Seleccione una nota de seguimiento válida.");
    }
    return this.followUp.managed(request.actor, laboratoryId, userId, noteId);
  }
}
