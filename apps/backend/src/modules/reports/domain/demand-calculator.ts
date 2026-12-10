import type {
  DemandFact, DemandTotals, HeatCell, HeatMap, HourFact, PeakHours, RankedActivity, UnmetDemand, UnmetFact,
} from "./entities/demand-report.entity";

const round1 = (value: number) => Math.round(value * 10) / 10;

// ISO weekday of a calendar date: 1 = Monday ... 7 = Sunday. The date has no time zone, so UTC is exact.
export function isoWeekday(date: string) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

// Ranks the activities by total reservations (most first, ties by name). Activities without reservations are kept
// at the bottom so low demand is visible instead of the activity disappearing from the list.
export function rankActivities(facts: DemandFact[]): { ranking: RankedActivity[]; totals: DemandTotals } {
  const rows = facts.map((fact) => ({ ...fact, reservations: fact.confirmed + fact.pendingApproval + fact.notApproved }));
  rows.sort((a, b) => b.reservations - a.reservations || a.activityName.localeCompare(b.activityName, "es") || a.activityId.localeCompare(b.activityId));

  const totals = rows.reduce<DemandTotals>((sum, row) => ({
    reservations: sum.reservations + row.reservations,
    confirmed: sum.confirmed + row.confirmed,
    pendingApproval: sum.pendingApproval + row.pendingApproval,
    notApproved: sum.notApproved + row.notApproved,
  }), { reservations: 0, confirmed: 0, pendingApproval: 0, notApproved: 0 });

  const ranking = rows.map((row, index) => ({
    position: index > 0 && rows[index - 1].reservations === row.reservations ? 0 : index + 1,
    activityId: row.activityId,
    activityName: row.activityName,
    active: row.active,
    reservations: row.reservations,
    confirmed: row.confirmed,
    pendingApproval: row.pendingApproval,
    notApproved: row.notApproved,
    share: totals.reservations === 0 ? null : round1((row.reservations / totals.reservations) * 100),
  }));
  // Tied rows take the position of the first row with the same total.
  ranking.forEach((row, index) => { if (row.position === 0) row.position = ranking[index - 1].position; });
  return { ranking, totals };
}

// Sums the confirmed reservations by weekday and starting hour over the whole period.
export function buildHeatMap(facts: HourFact[]): HeatMap {
  const sums = new Map<string, HeatCell>();
  for (const { date, hour, reservations } of facts) {
    const weekday = isoWeekday(date);
    const key = `${weekday}-${hour}`;
    const cell = sums.get(key) ?? { weekday, hour, reservations: 0 };
    cell.reservations += reservations;
    sums.set(key, cell);
  }
  const cells = [...sums.values()].sort((a, b) => a.weekday - b.weekday || a.hour - b.hour);
  if (cells.length === 0) return { weekdays: [], hours: [], cells: [], max: 0 };
  const first = Math.min(...cells.map((cell) => cell.hour));
  const last = Math.max(...cells.map((cell) => cell.hour));
  return {
    weekdays: [...new Set(cells.map((cell) => cell.weekday))],
    hours: Array.from({ length: last - first + 1 }, (_, index) => first + index),
    cells,
    max: Math.max(...cells.map((cell) => cell.reservations)),
  };
}

// The peak of a day is the hour with the most confirmed reservations; when several hours tie, all of them are peaks.
function peakOf(counts: Map<number, number>) {
  const max = Math.max(...counts.values());
  return { hours: [...counts.entries()].filter(([, value]) => value === max).map(([hour]) => hour).sort((a, b) => a - b), reservations: max };
}

export function findPeaks(facts: HourFact[]): PeakHours {
  const days = new Map<string, Map<number, number>>();
  const weekdays = new Map<number, Map<number, number>>();
  for (const { date, hour, reservations } of facts) {
    const day = days.get(date) ?? new Map<number, number>();
    day.set(hour, (day.get(hour) ?? 0) + reservations);
    days.set(date, day);
    const weekday = weekdays.get(isoWeekday(date)) ?? new Map<number, number>();
    weekday.set(hour, (weekday.get(hour) ?? 0) + reservations);
    weekdays.set(isoWeekday(date), weekday);
  }
  return {
    byWeekday: [...weekdays.entries()].sort(([a], [b]) => a - b).map(([weekday, counts]) => ({ weekday, ...peakOf(counts) })),
    byDay: [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, counts]) => ({ date, ...peakOf(counts) })),
  };
}

// The two causes are reported side by side and never summed into one figure.
export function summarizeUnmet(facts: UnmetFact[]): UnmetDemand {
  const byActivity = facts.filter((fact) => fact.noCapacity > 0 || fact.minimumNotReached > 0)
    .sort((a, b) => (b.noCapacity + b.minimumNotReached) - (a.noCapacity + a.minimumNotReached) || a.activityName.localeCompare(b.activityName, "es"));
  return {
    noCapacity: byActivity.reduce((sum, fact) => sum + fact.noCapacity, 0),
    minimumNotReached: byActivity.reduce((sum, fact) => sum + fact.minimumNotReached, 0),
    byActivity,
  };
}