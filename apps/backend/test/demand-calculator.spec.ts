import { buildHeatMap, findPeaks, isoWeekday, rankActivities, summarizeUnmet } from "../src/modules/reports/domain/demand-calculator";

const fact = (id: string, name: string, confirmed: number, pendingApproval = 0, notApproved = 0, active = true) =>
  ({ activityId: id, activityName: name, active, confirmed, pendingApproval, notApproved });

describe("isoWeekday", () => {
  it("numbers Monday as 1 and Sunday as 7", () => {
    expect(isoWeekday("2026-12-07")).toBe(1);
    expect(isoWeekday("2026-12-11")).toBe(5);
    expect(isoWeekday("2026-12-13")).toBe(7);
  });
});

describe("rankActivities", () => {
  it("orders by total reservations, adds the three states and gives each share", () => {
    const { ranking, totals } = rankActivities([fact("1", "Soldadura", 5, 1, 0), fact("2", "Torno", 10, 2, 3), fact("3", "Corte", 4)]);
    expect(ranking.map((row) => row.activityName)).toEqual(["Torno", "Soldadura", "Corte"]);
    expect(ranking.map((row) => row.reservations)).toEqual([15, 6, 4]);
    expect(ranking.map((row) => row.share)).toEqual([60, 24, 16]);
    expect(totals).toEqual({ reservations: 25, confirmed: 19, pendingApproval: 3, notApproved: 3 });
  });

  it("gives tied activities the same position and then skips", () => {
    const { ranking } = rankActivities([fact("1", "B", 3), fact("2", "A", 3), fact("3", "C", 1)]);
    expect(ranking.map((row) => [row.activityName, row.position])).toEqual([["A", 1], ["B", 1], ["C", 3]]);
  });

  it("keeps activities without reservations at the bottom", () => {
    const { ranking } = rankActivities([fact("1", "Sin uso", 0), fact("2", "Con uso", 2)]);
    expect(ranking.map((row) => row.activityName)).toEqual(["Con uso", "Sin uso"]);
    expect(ranking[1].reservations).toBe(0);
    expect(ranking[1].share).toBe(0);
  });

  it("shows no share when the period has no reservations at all", () => {
    const { ranking, totals } = rankActivities([fact("1", "A", 0), fact("2", "B", 0)]);
    expect(ranking.map((row) => row.share)).toEqual([null, null]);
    expect(totals.reservations).toBe(0);
  });

  it("returns empty results for no activities", () => {
    expect(rankActivities([])).toEqual({ ranking: [], totals: { reservations: 0, confirmed: 0, pendingApproval: 0, notApproved: 0 } });
  });
});

describe("buildHeatMap", () => {
  it("adds the days with the same weekday and hour and fills the hours in between", () => {
    const map = buildHeatMap([
      { date: "2026-12-07", hour: 8, reservations: 2 },
      { date: "2026-12-14", hour: 8, reservations: 3 },
      { date: "2026-12-07", hour: 14, reservations: 1 },
      { date: "2026-12-09", hour: 10, reservations: 4 },
    ]);
    expect(map.weekdays).toEqual([1, 3]);
    expect(map.hours).toEqual([8, 9, 10, 11, 12, 13, 14]);
    expect(map.cells).toEqual([
      { weekday: 1, hour: 8, reservations: 5 }, { weekday: 1, hour: 14, reservations: 1 }, { weekday: 3, hour: 10, reservations: 4 },
    ]);
    expect(map.max).toBe(5);
  });

  it("is empty without data", () => {
    expect(buildHeatMap([])).toEqual({ weekdays: [], hours: [], cells: [], max: 0 });
  });
});

describe("findPeaks", () => {
  it("takes the hour with most reservations of each day and shows all the tied hours", () => {
    const { byDay } = findPeaks([
      { date: "2026-12-07", hour: 8, reservations: 3 }, { date: "2026-12-07", hour: 10, reservations: 3 }, { date: "2026-12-07", hour: 14, reservations: 1 },
      { date: "2026-12-08", hour: 14, reservations: 2 },
    ]);
    expect(byDay).toEqual([{ date: "2026-12-07", hours: [8, 10], reservations: 3 }, { date: "2026-12-08", hours: [14], reservations: 2 }]);
  });

  it("finds the peak of each weekday over the whole period", () => {
    const { byWeekday } = findPeaks([
      { date: "2026-12-07", hour: 8, reservations: 2 }, { date: "2026-12-14", hour: 8, reservations: 2 }, { date: "2026-12-14", hour: 10, reservations: 3 },
      { date: "2026-12-09", hour: 16, reservations: 1 },
    ]);
    expect(byWeekday).toEqual([{ weekday: 1, hours: [8], reservations: 4 }, { weekday: 3, hours: [16], reservations: 1 }]);
  });

  it("has no peaks without data", () => {
    expect(findPeaks([])).toEqual({ byWeekday: [], byDay: [] });
  });
});

describe("summarizeUnmet", () => {
  it("keeps the two causes apart and never adds them into one figure", () => {
    const result = summarizeUnmet([
      { activityId: "1", activityName: "Torno", noCapacity: 4, minimumNotReached: 0 },
      { activityId: "2", activityName: "Corte", noCapacity: 1, minimumNotReached: 5 },
      { activityId: "3", activityName: "Nada", noCapacity: 0, minimumNotReached: 0 },
    ]);
    expect(result.noCapacity).toBe(5);
    expect(result.minimumNotReached).toBe(5);
    expect(Object.keys(result).includes("total")).toBe(false);
    expect(result.byActivity.map((row) => row.activityName)).toEqual(["Corte", "Torno"]);
  });
});
