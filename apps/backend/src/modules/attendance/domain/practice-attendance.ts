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
  groupAttendees?: number | null;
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
  const grouped = reservation.groupAttendees !== undefined;
  const total = reservation.groupAttendees === undefined ? actualAttendees : reservation.groupAttendees;
  const awaitingDecision = total !== null && total < minimumAttendees && !reservation.practiceDecision;
  const isConfirmed = reservation.status === "confirmed";
  const isOpen = isConfirmed && reservation.startsAt <= now && now < reservation.endsAt;
  const canRecord = grouped
    ? reservation.practiceDecision?.result !== "do_not_proceed" && (actualAttendees === null || actualAttendees < maximumAttendees)
    : !reservation.practiceDecision && (actualAttendees === null || (awaitingDecision && actualAttendees < maximumAttendees));
  return {
    canRecordAttendance: isOpen && canRecord,
    canDecidePractice: isOpen && awaitingDecision,
    closedWithoutDecision: isConfirmed && now >= reservation.endsAt && awaitingDecision,
  };
}
