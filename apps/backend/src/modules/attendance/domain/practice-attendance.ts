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
  activityMaximum?: number;
  attendanceRecord?: { registeredAt: string; registeredBy: string | null; source: "qr" | "manual" | "correction" } | null;
  groupAttendees?: number | null;
  attendancePlaces?: number[] | null;
}

export interface AttendanceChange {
  expectedRevision: number;
  expectedActualAttendees: number | null;
}

export interface AttendanceCapture extends AttendanceChange {
  actualAttendees: number;
  attendancePlaces?: number[];
}

export interface AttendanceCorrection extends AttendanceCapture {
  expectedAttendancePlaces: number[] | null;
  reason: string;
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
    canCorrectAttendance: canCorrectAttendance(reservation, now),
  };
}

function correctionDeadline(endsAt: Date) {
  const hour = 3_600_000;
  // Move along the Bogotá calendar while counting the full 24 hours of each working day.
  const local = new Date(endsAt.getTime() - 5 * hour);
  let hours = 48 * hour;
  while (hours > 0) {
    const nextDay = new Date(local);
    nextDay.setUTCHours(24, 0, 0, 0);
    const weekday = local.getUTCDay();
    const step = Math.min(hours, nextDay.getTime() - local.getTime());
    if (weekday > 0 && weekday < 6) {
      local.setTime(local.getTime() + step);
      hours -= step;
    } else {
      local.setTime(nextDay.getTime());
    }
  }
  return local.getTime() + 5 * hour;
}

export function canCorrectAttendance(reservation: Pick<PracticeAttendance, "actualAttendees"> & {
  status: string; startsAt: Date; endsAt: Date;
}, now: Date) {
  const { status, startsAt, endsAt, actualAttendees } = reservation;
  return ["confirmed", "completed", "in_progress", "no_show"].includes(status) && now >= startsAt &&
    (actualAttendees !== null || now >= endsAt) && now.getTime() <= correctionDeadline(endsAt);
}
