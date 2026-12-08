export const practiceDecisionResults = ["proceed", "do_not_proceed"] as const;
export type PracticeDecisionResult = (typeof practiceDecisionResults)[number];

export interface PracticeDecision {
  result: PracticeDecisionResult;
  reason: string;
  decidedAt: string;
}

export interface PracticeAttendance {
  actualAttendees: number | null;
  minimumAttendees: number;
  maximumAttendees: number;
}

export interface AttendanceChange {
  expectedRevision: number;
  expectedActualAttendees: number | null;
}

export interface AttendanceCapture extends AttendanceChange {
  actualAttendees: number;
}

export interface PracticeDecisionInput extends AttendanceChange {
  expectedMinimumAttendees: number;
  result: PracticeDecisionResult;
  reason: string;
}

export function practiceAttendanceActions(reservation: PracticeAttendance & {
  status: string;
  startsAt: Date;
  endsAt: Date;
  practiceDecision: PracticeDecision | null;
}, now: Date) {
  const { actualAttendees, minimumAttendees, maximumAttendees } = reservation;
  const awaitingDecision = actualAttendees !== null && actualAttendees < minimumAttendees && !reservation.practiceDecision;
  const isConfirmed = reservation.status === "confirmed";
  const isOpen = isConfirmed && reservation.startsAt <= now && now < reservation.endsAt;
  return {
    canRecordAttendance: isOpen && !reservation.practiceDecision &&
      (actualAttendees === null || (awaitingDecision && actualAttendees < maximumAttendees)),
    canDecidePractice: isOpen && awaitingDecision,
    closedWithoutDecision: isConfirmed && now >= reservation.endsAt && awaitingDecision,
  };
}
