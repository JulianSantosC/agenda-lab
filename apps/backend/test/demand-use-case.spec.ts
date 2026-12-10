import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";

import { GetDemandReportUseCase } from "../src/modules/reports/domain/use-cases/get-demand-report.use-case";

const NOW = new Date("2026-12-09T20:00:00-05:00");
const admin = { userId: "7", role: "laboratory_admin" };

function setup() {
  const calls: { name: string; args: unknown[] }[] = [];
  const reservations = {
    transaction: async (work: (transaction: object) => Promise<unknown>, isolation?: string) => {
      calls.push({ name: "transaction", args: [isolation] });
      return work({});
    },
    laboratory: async (_transaction: object, id: string) => (id === "1" ? { schema_name: "lab_x", administratorIds: ["7"] } : null),
    clock: async () => NOW,
  };
  const demand = {
    findDemand: async (_t: object, schema: string, filter: unknown) => {
      calls.push({ name: "findDemand", args: [schema, filter] });
      return [
        { activityId: "1", activityName: "Torno", active: true, confirmed: 6, pendingApproval: 1, notApproved: 1 },
        { activityId: "2", activityName: "Corte", active: true, confirmed: 0, pendingApproval: 0, notApproved: 0 },
      ];
    },
    findHours: async (_t: object, schema: string, filter: unknown) => {
      calls.push({ name: "findHours", args: [schema, filter] });
      return [{ date: "2026-12-07", hour: 8, reservations: 3 }, { date: "2026-12-07", hour: 10, reservations: 3 }];
    },
    findUnmet: async (_t: object, schema: string, filter: unknown) => {
      calls.push({ name: "findUnmet", args: [schema, filter] });
      return [{ activityId: "1", activityName: "Torno", noCapacity: 2, minimumNotReached: 4 }];
    },
  };
  return { calls, useCase: new GetDemandReportUseCase(reservations as never, demand as never) };
}

describe("demand report", () => {
  it("covers the last 30 days by default and reads everything in one repeatable-read transaction", async () => {
    const { calls, useCase } = setup();
    const report = await useCase.execute(admin, "1", {});
    expect(calls[0]).toEqual({ name: "transaction", args: ["repeatable read"] });
    const filter = { from: "2026-11-10", to: "2026-12-09", activityId: null };
    expect(calls.slice(1).map((call) => call.args)).toEqual([["lab_x", filter], ["lab_x", filter], ["lab_x", filter]]);
    expect(report.period).toEqual({ from: "2026-11-10", to: "2026-12-09" });
    expect(report.generatedAt).toEqual(NOW);
  });

  it("passes the period and the activity filter to every read", async () => {
    const { calls, useCase } = setup();
    const report = await useCase.execute(admin, "1", { from: "2026-11-01", to: "2026-11-30", activityId: "2" });
    expect(calls.slice(1).every((call) => JSON.stringify(call.args[1]) === JSON.stringify({ from: "2026-11-01", to: "2026-11-30", activityId: "2" }))).toBe(true);
    expect(report.filters).toEqual({ activityId: "2" });
  });

  it("ranks the activities, builds the heat map and the peaks, and keeps the two waitlist causes apart", async () => {
    const { useCase } = setup();
    const report = await useCase.execute(admin, "1", {});
    expect(report.ranking.map((row) => [row.activityName, row.reservations, row.position])).toEqual([["Torno", 8, 1], ["Corte", 0, 2]]);
    expect(report.totals).toEqual({ reservations: 8, confirmed: 6, pendingApproval: 1, notApproved: 1 });
    expect(report.heatMap.cells).toEqual([{ weekday: 1, hour: 8, reservations: 3 }, { weekday: 1, hour: 10, reservations: 3 }]);
    expect(report.peaks.byDay).toEqual([{ date: "2026-12-07", hours: [8, 10], reservations: 3 }]);
    expect(report.unmet.noCapacity).toBe(2);
    expect(report.unmet.minimumNotReached).toBe(4);
    expect(Object.keys(report.unmet).includes("total")).toBe(false);
  });

  it("describes what is counted, with both waitlist causes", async () => {
    const { useCase } = setup();
    const { measure } = await useCase.execute(admin, "1", {});
    expect(measure.reservationGroups.map((group) => group.key)).toEqual(["confirmed", "pendingApproval", "notApproved"]);
    expect(measure.unmet.map((cause) => cause.key)).toEqual(["noCapacity", "minimumNotReached"]);
  });

  it("is only available to the administrator of that laboratory and reads nothing otherwise", async () => {
    const { calls, useCase } = setup();
    await expect(useCase.execute({ userId: "7", role: "student" }, "1", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(useCase.execute({ userId: "9", role: "laboratory_admin" }, "1", {})).rejects.toBeInstanceOf(NotFoundException);
    await expect(useCase.execute(admin, "2", {})).rejects.toBeInstanceOf(NotFoundException);
    expect(calls.filter((call) => call.name !== "transaction").length).toBe(0);
  });

  it("rejects invalid periods in Spanish before reading anything", async () => {
    const { calls, useCase } = setup();
    const bad = async (query: { from?: string; to?: string }, message: string) => {
      await expect(useCase.execute(admin, "1", query)).rejects.toThrow(message);
      await expect(useCase.execute(admin, "1", query)).rejects.toBeInstanceOf(BadRequestException);
    };
    await bad({ from: "2026-13-40", to: "2026-12-01" }, "fechas válidas");
    await bad({ from: "2026-12-02", to: "2026-12-01" }, "no puede ser posterior");
    await bad({ from: "2026-01-01", to: "2026-12-01" }, "no puede superar 186");
    expect(calls.filter((call) => call.name !== "transaction").length).toBe(0);
  });
});
