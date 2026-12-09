import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOkResponse, ApiProperty, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { PracticeDecisionResponse } from "../../attendance/transport/practice-decision.response";
import { InstructorAccessGuard, type InstitutionalRequest, StudentAccessGuard } from "../../identity/transport/student-access.guard";
import { ReservationService } from "../domain/reservation.service";
import { cancellationTypes, type CancellationType } from "../persistence/reservation.repository";

const dateTime = { type: String, format: "date-time" };

export class OwnReservationResponse {
  @ApiProperty({ example: "123" })
  id!: string;

  @ApiProperty({ example: "1" })
  laboratoryId!: string;

  @ApiProperty()
  laboratoryName!: string;

  @ApiProperty()
  activityName!: string;

  @ApiProperty({ type: String, nullable: true, required: false })
  courseGroup?: string | null;

  @ApiProperty({ type: String, nullable: true })
  reference!: string | null;

  @ApiProperty({ example: "confirmed" })
  status!: string;

  @ApiProperty({ enum: ["admin_approval", "instructor_endorsement"], isArray: true })
  reviews!: string[];

  @ApiProperty({ type: String, nullable: true })
  outcomeReason!: string | null;

  @ApiProperty({ type: PracticeDecisionResponse, nullable: true })
  practiceDecision!: PracticeDecisionResponse | null;

  @ApiProperty({ type: Number, nullable: true })
  attendees!: number | null;

  @ApiProperty(dateTime)
  startsAt!: Date;

  @ApiProperty(dateTime)
  endsAt!: Date;

  @ApiProperty({ ...dateTime, nullable: true })
  cancellationDeadline!: Date | null;

  @ApiProperty({ ...dateTime, nullable: true })
  rescheduleDeadline!: Date | null;

  @ApiProperty({ type: Boolean, nullable: true })
  cancellationDeadlinePassed!: boolean | null;

  @ApiProperty()
  canCancel!: boolean;

  @ApiProperty()
  canReschedule!: boolean;

  @ApiProperty()
  revision!: number;

  @ApiProperty({ enum: cancellationTypes, nullable: true })
  cancellationType!: CancellationType | null;

  @ApiProperty({ ...dateTime, nullable: true })
  cancelledAt!: Date | null;

  @ApiProperty({ type: Boolean, nullable: true })
  rescheduleDeadlinePassed!: boolean | null;
}

class OwnReservationsResponse {
  @ApiProperty({ type: [OwnReservationResponse], description: "Current and future slots, earliest first." })
  upcoming!: OwnReservationResponse[];

  @ApiProperty({ type: [OwnReservationResponse], description: "Reservations with an ended slot, most recent first." })
  past!: OwnReservationResponse[];
}

class OwnGroupReservationResponse extends OwnReservationResponse {
  @ApiProperty({ example: "1" })
  activityId!: string;

  @ApiProperty({ type: Number, nullable: true, minimum: 0, description: "Recorded count for this reservation, or null if no count has been recorded." })
  actualAttendees!: number | null;
}

class OwnGroupReservationsResponse extends OwnReservationsResponse {
  @ApiProperty({ type: [OwnGroupReservationResponse] })
  declare upcoming: OwnGroupReservationResponse[];

  @ApiProperty({ type: [OwnGroupReservationResponse] })
  declare past: OwnGroupReservationResponse[];
}

@ApiTags("Reservations")
@ApiCookieAuth()
@Controller("me")
export class OwnReservationsController {
  constructor(private readonly reservations: ReservationService) {}

  @Get("reservations")
  @UseGuards(StudentAccessGuard)
  @ApiOkResponse({ type: OwnReservationsResponse })
  @ApiUnauthorizedResponse({ description: "An active institutional session is required." })
  @ApiForbiddenResponse({ description: "Only students who accepted the current data policy can list their reservations." })
  list(@Req() request: InstitutionalRequest): Promise<OwnReservationsResponse> {
    return this.reservations.listOwn(request.actor.userId);
  }

  @Get("group-reservations")
  @UseGuards(InstructorAccessGuard)
  @ApiOkResponse({ type: OwnGroupReservationsResponse })
  @ApiUnauthorizedResponse({ description: "An active institutional session is required." })
  @ApiForbiddenResponse({ description: "Only instructors and monitors who accepted the current data policy can list their group reservations." })
  listGroups(@Req() request: InstitutionalRequest): Promise<OwnGroupReservationsResponse> {
    return this.reservations.listOwn(request.actor.userId, true);
  }
}
