import { exportCatalog } from "../src/modules/reports/domain/export-catalog";
import { demandRows, followUpRows, lateEventRows, noShowRows, occupancyRows, reservationRows } from "../src/modules/reports/domain/export-rows";

const at = new Date("2026-12-08T15:30:00-05:00");

describe("export catalog", () => {
  it("documents every column and every export", () => {
    expect(exportCatalog.map((definition) => definition.kind)).toEqual(["reservations", "occupancy", "no-show", "demand", "late-events", "follow-up-users"]);
    for (const definition of exportCatalog) {
      expect(definition.columns.length > 0).toBe(true);
      expect(definition.columns.every((column) => column.header.length > 0 && column.description.length > 0)).toBe(true);
    }
  });

  it("marks exactly the exports that carry names or emails as personal data", () => {
    const personal = exportCatalog.filter((definition) => definition.personalData).map((definition) => definition.kind);
    expect(personal).toEqual(["reservations", "late-events", "follow-up-users"]);
    const withEmail = exportCatalog.filter((definition) => definition.columns.some((column) => column.header === "Correo institucional")).map((definition) => definition.kind);
    expect(withEmail).toEqual(personal);
  });
});

describe("export rows", () => {
  it("writes reservations with the status in Spanish and the creation time in Colombia time", () => {
    const { headers, rows } = reservationRows([{
      reference: "R-1", date: "2026-12-07", startTime: "08:00", endTime: "10:00", activityName: "Torno", ruleVersion: 2, status: "no_show",
      userName: "Ana Pérez", userEmail: "ana@unal.edu.co", registeredAttendees: 4, actualAttendees: null, createdAt: at,
    }]);
    expect(headers.length).toBe(12);
    expect(rows).toEqual([["R-1", "2026-12-07", "08:00", "10:00", "Torno", 2, "Inasistencia", "Ana Pérez", "ana@unal.edu.co", 4, null, "2026-12-08 15:30"]]);
  });

  it("writes occupancy by slot and never turns missing evidence into 0", () => {
    const { headers, rows } = occupancyRows({ bySlot: [
      { date: "2026-12-07", startsAt: new Date("2026-12-07T08:00:00-05:00"), endsAt: new Date("2026-12-07T10:00:00-05:00"), activities: ["Torno", "Corte"], status: "ended",
        reservedAttendees: 20, reservedPercent: 33.3, verifiedAttendees: null, verifiedPercent: null, pendingVerification: 2 },
    ] });
    expect(headers.length).toBe(10);
    expect(rows).toEqual([["2026-12-07", "08:00", "10:00", "Torno, Corte", "Terminada", 20, 33.3, "Sin datos", "Sin datos", 2]]);
  });

  it("writes the no-show total and activities of each period, with Sin datos when no outcome is recorded", () => {
    const figures = { attended: 7, noShow: 3, unregistered: 2, recorded: 10, noShowRate: 30 };
    const none = { attended: 0, noShow: 0, unregistered: 4, recorded: 0, noShowRate: null };
    const { headers, rows } = noShowRows({
      base: { from: "2026-11-10", to: "2026-12-09", ...figures, byActivity: [{ activityId: "1", activityName: "Torno", ...figures }] },
      comparison: { from: "2026-10-10", to: "2026-11-09", ...none, byActivity: [{ activityId: "1", activityName: "Torno", ...none }] },
    });
    expect(headers.length).toBe(8);
    expect(rows).toEqual([
      ["Base", "2026-11-10", "2026-12-09", "Todas las actividades", 7, 3, 2, 30],
      ["Base", "2026-11-10", "2026-12-09", "Torno", 7, 3, 2, 30],
      ["Comparación", "2026-10-10", "2026-11-09", "Todas las actividades", 0, 0, 4, "Sin datos"],
      ["Comparación", "2026-10-10", "2026-11-09", "Torno", 0, 0, 4, "Sin datos"],
    ]);
  });

  it("writes demand with the two waitlist causes in separate columns and adds activities that only have waitlist requests", () => {
    const { headers, rows } = demandRows({
      ranking: [
        { position: 1, activityId: "1", activityName: "Torno", active: true, reservations: 8, confirmed: 6, pendingApproval: 1, notApproved: 1, share: 100 },
        { position: 2, activityId: "2", activityName: "Corte", active: true, reservations: 0, confirmed: 0, pendingApproval: 0, notApproved: 0, share: 0 },
      ],
      unmet: { noCapacity: 3, minimumNotReached: 5, byActivity: [
        { activityId: "1", activityName: "Torno", noCapacity: 2, minimumNotReached: 4 },
        { activityId: "9", activityName: "Pulido", noCapacity: 1, minimumNotReached: 1 },
      ] },
    });
    expect(headers.length).toBe(9);
    expect(rows).toEqual([
      [1, "Torno", 8, 6, 1, 1, 100, 2, 4],
      [null, "Corte", 0, 0, 0, 0, 0, 0, 0],
      [null, "Pulido", 0, 0, 0, 0, 0, 1, 1],
    ]);
  });

  it("writes late events and users with a note", () => {
    const late = lateEventRows([{ id: "1", type: "late_reschedule", occurredAt: at, reservationId: "5", reservationReference: "R-5", activityName: "Torno",
      userId: "3", userName: "Ana Pérez", userEmail: "ana@unal.edu.co", ruleVersion: null }]);
    expect(late.headers.length).toBe(7);
    expect(late.rows).toEqual([["2026-12-08 15:30", "Reprogramación tardía", "Ana Pérez", "ana@unal.edu.co", "R-5", "Torno", null]]);
    const users = followUpRows([{ noteId: "9", userId: "3", userName: "Ana Pérez", userEmail: "ana@unal.edu.co", createdAt: at, remainingReviews: 0,
      status: "exhausted", origins: { lateCancellation: 1, lateReschedule: 0, noShow: 2 } }]);
    expect(users.headers.length).toBe(8);
    expect(users.rows).toEqual([["Ana Pérez", "ana@unal.edu.co", "Agotada", 0, "2026-12-08", 1, 0, 2]]);
  });

  it("keeps every row as wide as its header", () => {
    const sample = reservationRows([]);
    expect(sample.headers.length).toBe(exportCatalog[0].columns.length);
  });
});