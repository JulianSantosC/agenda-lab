import { ApiProperty } from "@nestjs/swagger";
import { type PracticeDecision, type PracticeDecisionResult, practiceDecisionResults } from "../domain/practice-attendance";

export class PracticeDecisionResponse implements PracticeDecision {
  @ApiProperty({ enum: practiceDecisionResults })
  result!: PracticeDecisionResult;

  @ApiProperty()
  reason!: string;

  @ApiProperty({ format: "date-time" })
  decidedAt!: string;
}
