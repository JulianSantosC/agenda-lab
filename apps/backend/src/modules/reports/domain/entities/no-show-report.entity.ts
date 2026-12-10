/*
 * HU-42: no-show rate of a laboratory.
 * Rate = "No asistió" / ("Asistió" + "No asistió") * 100. Reservations without a recorded attendance
 * ("Sin registrar") are counted apart and never enter the rate, so a missing record is not read as attendance.
 */

// Reservations of one activity whose slot already ended, classified by attendance.
export type AttendanceFact = {
  activityId: string;
  activityName: string;
  attended: number;
  noShow: number;
  unregistered: number;
};

export type AttendanceFigures = {
  attended: number;
  noShow: number;
  unregistered: number;
  // Reservations with a recorded outcome: attended + noShow (the denominator of the rate).
  recorded: number;
  // Null ("Sin datos") when no outcome was recorded, never 0.
  noShowRate: number | null;
};

export type AttendanceSummary = AttendanceFigures & {
  byActivity: ({ activityId: string; activityName: string } & AttendanceFigures)[];
};

export type PeriodComparison = {
  // Change in percentage points: comparison period minus base period. Null if either period has no data.
  rateDifference: number | null;
  direction: "up" | "down" | "same" | null;
};

export type NoShowPeriod = AttendanceSummary & { from: string; to: string };

export type NoShowReport = {
  base: NoShowPeriod;
  comparison: NoShowPeriod | null;
  difference: PeriodComparison | null;
  filters: { activityId: string | null };
};