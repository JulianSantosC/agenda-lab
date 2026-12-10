import { compareSummaries, summarizeAttendance } from "../src/modules/reports/domain/no-show-calculator";
import type { AttendanceFact } from "../src/modules/reports/domain/entities/no-show-report.entity";

const fact = (activityId: string, activityName: string, attended: number, noShow: number, unregistered = 0): AttendanceFact =>
  ({ activityId, activityName, attended, noShow, unregistered });

describe("no-show report", () => {
  it("computes the rate as no-shows over attended plus no-shows", () => {
    const summary = summarizeAttendance([fact("1", "Práctica A", 18, 2, 5)]);
    expect(summary).toMatchObject({ attended: 18, noShow: 2, unregistered: 5, recorded: 20, noShowRate: 10 });
  });

  it("keeps unregistered reservations out of the rate and reports them apart", () => {
    const withPending = summarizeAttendance([fact("1", "Práctica A", 18, 2, 40)]);
    const withoutPending = summarizeAttendance([fact("1", "Práctica A", 18, 2, 0)]);
    expect(withPending.noShowRate).toBe(withoutPending.noShowRate);
    expect(withPending.unregistered).toBe(40);
  });

  it("shows no data, not zero, when nothing was recorded", () => {
    const summary = summarizeAttendance([fact("1", "Práctica A", 0, 0, 4)]);
    expect(summary.noShowRate).toBeNull();
    expect(summary.unregistered).toBe(4);
    expect(summary.byActivity[0].noShowRate).toBeNull();
  });

  it("reports a real zero when people attended and nobody missed", () => {
    expect(summarizeAttendance([fact("1", "Práctica A", 12, 0)]).noShowRate).toBe(0);
  });

  it("returns empty figures without failing when the period has no reservations", () => {
    expect(summarizeAttendance([])).toEqual({ attended: 0, noShow: 0, unregistered: 0, recorded: 0, noShowRate: null, byActivity: [] });
  });

  it("adds the activities up and keeps their own rates, sorted by name", () => {
    const summary = summarizeAttendance([fact("2", "Práctica B", 9, 1, 2), fact("1", "Práctica A", 6, 4, 1)]);
    expect(summary).toMatchObject({ attended: 15, noShow: 5, unregistered: 3, recorded: 20, noShowRate: 25 });
    expect(summary.byActivity.map((row) => [row.activityName, row.noShowRate])).toEqual([["Práctica A", 40], ["Práctica B", 10]]);
  });

  it("rounds to one decimal", () => {
    expect(summarizeAttendance([fact("1", "Práctica A", 2, 1)]).noShowRate).toBe(33.3);
  });

  it("compares two periods in percentage points", () => {
    const base = summarizeAttendance([fact("1", "Práctica A", 18, 2)]);
    expect(compareSummaries(base, summarizeAttendance([fact("1", "Práctica A", 17, 3)]))).toEqual({ rateDifference: 5, direction: "up" });
    expect(compareSummaries(base, summarizeAttendance([fact("1", "Práctica A", 20, 0)]))).toEqual({ rateDifference: -10, direction: "down" });
    expect(compareSummaries(base, summarizeAttendance([fact("1", "Práctica A", 9, 1)]))).toEqual({ rateDifference: 0, direction: "same" });
  });

  it("does not compare when one period has no recorded attendance", () => {
    const base = summarizeAttendance([fact("1", "Práctica A", 18, 2)]);
    const empty = summarizeAttendance([fact("1", "Práctica A", 0, 0, 7)]);
    expect(compareSummaries(base, empty)).toEqual({ rateDifference: null, direction: null });
    expect(compareSummaries(empty, base)).toEqual({ rateDifference: null, direction: null });
  });
});