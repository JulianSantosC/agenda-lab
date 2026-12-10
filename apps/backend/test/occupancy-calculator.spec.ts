import { buildOccupancyReport } from "../src/modules/reports/domain/occupancy-calculator";
import type { BlockFact, SlotFact } from "../src/modules/reports/domain/entities/occupancy-report.entity";

const at = (day: string, time: string) => new Date(`${day}T${time}:00-05:00`);

function fact(id: string, activityId: string, day: string, from: string, to: string,
  reservedAttendees: number, verifiedAttendees: number, confirmedReservations: number, unverifiedReservations = 0): SlotFact {
  return {
    slotId: id, activityId, activityName: activityId === "1" ? "Práctica A" : "Práctica B", date: day,
    startsAt: at(day, from), endsAt: at(day, to), reservedAttendees, verifiedAttendees, confirmedReservations, unverifiedReservations,
  };
}

// Capacity 60. "Now" is 10 Dec 2026, noon: everything on the 9th has ended, the 20th has not.
const now = at("2026-12-10", "12:00");
const facts = [
  fact("1", "1", "2026-12-09", "08:00", "10:00", 20, 15, 2),
  fact("2", "2", "2026-12-09", "08:00", "10:00", 10, 5, 1),
  fact("3", "1", "2026-12-09", "10:00", "12:00", 6, 0, 1, 1),
  fact("4", "1", "2026-12-09", "14:00", "16:00", 0, 0, 0),
  fact("5", "1", "2026-12-20", "08:00", "10:00", 12, 0, 1),
];
const report = (blocks: BlockFact[] = [], source = facts) => buildOccupancyReport({ capacity: 60, facts: source, blocks, now });

describe("occupancy report", () => {
  it("keeps the three measures apart and computes them from the source data", () => {
    const { summary } = report();
    expect(summary.windows).toBe(4);
    expect(summary.windowsWithEvidence).toBe(2);
    expect(summary.reservedCapacity).toEqual({ percent: 20, attendees: 48, capacity: 240 });
    expect(summary.verifiedCapacity).toEqual({ percent: 16.7, attendees: 20, capacity: 120 });
    expect(summary.verifiedTime).toEqual({ percent: 50, usedHours: 2, availableHours: 4 });
  });

  it("shares the capacity between activities of the same window", () => {
    const slot = report().bySlot[0];
    expect(slot.activities).toEqual(["Práctica A", "Práctica B"]);
    expect(slot.reservedAttendees).toBe(30);
    expect(slot.reservedPercent).toBe(50);
    expect(slot.verifiedAttendees).toBe(20);
    expect(slot.verifiedPercent).toBe(33.3);
  });

  it("shows no data, not zero, when attendance was not recorded or the slot has not happened", () => {
    const [, unrecorded, , upcoming] = report().bySlot;
    expect(unrecorded).toMatchObject({ status: "ended", reservedAttendees: 6, verifiedAttendees: null, verifiedPercent: null, pendingVerification: 1 });
    expect(upcoming).toMatchObject({ status: "upcoming", reservedPercent: 20, verifiedAttendees: null, verifiedPercent: null, pendingVerification: 0 });
    const future = report().byDay[1];
    expect(future.verifiedCapacity).toEqual({ percent: null, attendees: null, capacity: null });
    expect(future.verifiedTime).toEqual({ percent: null, usedHours: null, availableHours: null });
  });

  it("counts an empty slot with no confirmed reservations as verified zero, so idle slots show up", () => {
    const idle = report().bySlot[2];
    expect(idle).toMatchObject({ reservedAttendees: 0, verifiedAttendees: 0, verifiedPercent: 0 });
  });

  it("splits the figures by activity and by day", () => {
    const { byActivity, byDay } = report();
    expect(byActivity.map((group) => group.activityName)).toEqual(["Práctica A", "Práctica B"]);
    expect(byActivity[0].reservedCapacity).toEqual({ percent: 15.8, attendees: 38, capacity: 240 });
    expect(byActivity[0].verifiedCapacity).toEqual({ percent: 12.5, attendees: 15, capacity: 120 });
    expect(byActivity[1].reservedCapacity.percent).toBe(16.7);
    expect(byActivity[1].verifiedCapacity.percent).toBe(8.3);
    expect(byActivity[1].verifiedTime).toEqual({ percent: 100, usedHours: 2, availableHours: 2 });
    expect(byDay.map((group) => group.date)).toEqual(["2026-12-09", "2026-12-20"]);
    expect(byDay[0].reservedCapacity).toEqual({ percent: 20, attendees: 36, capacity: 180 });
    expect(byDay[0].verifiedCapacity).toEqual({ percent: 16.7, attendees: 20, capacity: 120 });
  });

  it("does not count blocked time as available time", () => {
    const labBlock: BlockFact = { activityId: null, startsAt: at("2026-12-09", "14:00"), endsAt: at("2026-12-09", "15:00") };
    expect(report([labBlock]).summary.verifiedTime).toEqual({ percent: 66.7, usedHours: 2, availableHours: 3 });
  });

  it("keeps a window available when only one of its activities is blocked", () => {
    const blockB: BlockFact = { activityId: "2", startsAt: at("2026-12-09", "08:00"), endsAt: at("2026-12-09", "09:00") };
    expect(report([blockB]).summary.verifiedTime.availableHours).toBe(4);
    const blockA: BlockFact = { ...blockB, activityId: "1" };
    expect(report([blockA, blockB]).summary.verifiedTime.availableHours).toBe(3);
  });

  it("does not duplicate overlapping windows in the time measure", () => {
    const overlapping = [
      fact("1", "1", "2026-12-09", "08:00", "10:00", 5, 5, 1),
      fact("2", "1", "2026-12-09", "09:00", "11:00", 5, 5, 1),
    ];
    expect(report([], overlapping).summary.verifiedTime).toEqual({ percent: 100, usedHours: 3, availableHours: 3 });
  });

  it("returns empty groups without failing when the period has no slots", () => {
    const empty = report([], []);
    expect(empty.bySlot).toEqual([]);
    expect(empty.summary.reservedCapacity).toEqual({ percent: null, attendees: 0, capacity: 0 });
    expect(empty.summary.verifiedTime.percent).toBeNull();
  });
});