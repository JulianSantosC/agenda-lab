import type {
  AttendanceFact, AttendanceFigures, AttendanceSummary, PeriodComparison,
} from "./entities/no-show-report.entity";

const round1 = (value: number) => Math.round(value * 10) / 10;

// Raw (unrounded) rate, so differences between periods are not distorted by rounding twice.
function rawRate(attended: number, noShow: number): number | null {
  const recorded = attended + noShow;
  return recorded > 0 ? (noShow / recorded) * 100 : null;
}

function figures(attended: number, noShow: number, unregistered: number): AttendanceFigures {
  const rate = rawRate(attended, noShow);
  return { attended, noShow, unregistered, recorded: attended + noShow, noShowRate: rate === null ? null : round1(rate) };
}

export function summarizeAttendance(facts: AttendanceFact[]): AttendanceSummary {
  const byActivity = facts
    .map((fact) => ({ activityId: fact.activityId, activityName: fact.activityName, ...figures(fact.attended, fact.noShow, fact.unregistered) }))
    .sort((a, b) => a.activityName.localeCompare(b.activityName, "es"));
  const sum = (key: "attended" | "noShow" | "unregistered") => facts.reduce((total, fact) => total + fact[key], 0);
  return { ...figures(sum("attended"), sum("noShow"), sum("unregistered")), byActivity };
}

// Compares two summaries by their raw rates. Without data on both sides there is nothing to compare.
export function compareSummaries(base: AttendanceSummary, other: AttendanceSummary): PeriodComparison {
  const before = rawRate(base.attended, base.noShow);
  const after = rawRate(other.attended, other.noShow);
  if (before === null || after === null) return { rateDifference: null, direction: null };
  const difference = round1(after - before);
  return { rateDifference: difference, direction: difference > 0 ? "up" : difference < 0 ? "down" : "same" };
}