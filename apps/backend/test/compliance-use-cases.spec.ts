import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";

import type { FollowUpUser, LateEvent } from "../src/modules/reports/domain/entities/compliance-report.entity";
import { GetFollowUpUsersUseCase } from "../src/modules/reports/domain/use-cases/get-follow-up-users.use-case";
import { GetLateEventsUseCase } from "../src/modules/reports/domain/use-cases/get-late-events.use-case";

const NOW = new Date("2026-12-09T20:00:00-05:00");
const admin = { userId: "7", role: "laboratory_admin" };

const event: LateEvent = {
  id: "1", type: "late_cancellation", occurredAt: new Date("2026-12-08T10:00:00-05:00"), reservationId: "5", reservationReference: "R-5",
  activityName: "Actividad 1", userId: "3", userName: "Ana Pérez", userEmail: "ana@unal.edu.co", ruleVersion: 2,
};
const note: FollowUpUser = {
  noteId: "9", userId: "3", userName: "Ana Pérez", userEmail: "ana@unal.edu.co", createdAt: NOW, remainingReviews: 2, status: "active",
  origins: { lateCancellation: 1, lateReschedule: 0, noShow: 2 },
};

// Fakes record what happens so the tests can check the order and the content of the calls.
function setup(options: { auditFails?: boolean } = {}) {
  const calls: { name: string; args: unknown[] }[] = [];
  const reservations = {
    transaction: async (work: (transaction: object) => Promise<unknown>, isolation?: string) => {
      calls.push({ name: "transaction", args: [isolation] });
      return work({});
    },
    laboratory: async (_transaction: object, id: string) => (id === "1" ? { schema_name: "lab_x", administratorIds: ["7"] } : null),
    clock: async () => NOW,
  };
  const compliance = {
    findLateEvents: async (_t: object, schema: string, filter: unknown, page: unknown) => {
      calls.push({ name: "findLateEvents", args: [schema, filter, page] });
      return { items: [event], total: 41 };
    },
    findFollowUpUsers: async (_t: object, schema: string, filter: unknown, page: unknown) => {
      calls.push({ name: "findFollowUpUsers", args: [schema, filter, page] });
      return { items: [note], total: 1 };
    },
    auditConsultation: async (_t: object, schema: string, actorId: string, action: string, detail: unknown, now: Date) => {
      calls.push({ name: "audit", args: [schema, actorId, action, detail, now] });
      if (options.auditFails) throw new Error("audit failed");
    },
  };
  return {
    calls,
    lateEvents: new GetLateEventsUseCase(reservations as never, compliance as never),
    followUp: new GetFollowUpUsersUseCase(reservations as never, compliance as never),
  };
}

describe("late events report", () => {
  it("lists the last 30 days by default, in one repeatable-read transaction", async () => {
    const { calls, lateEvents } = setup();
    const result = await lateEvents.execute(admin, "1", {});
    expect(calls[0]).toEqual({ name: "transaction", args: ["repeatable read"] });
    expect(calls[1].args).toEqual(["lab_x", { from: "2026-11-10", to: "2026-12-09", type: null, user: null, ruleVersion: null }, { limit: 25, offset: 0 }]);
    expect(result.total).toBe(41);
    expect(result.items.length).toBe(1);
  });

  it("passes the filters and the page to the repository", async () => {
    const { calls, lateEvents } = setup();
    await lateEvents.execute(admin, "1", {
      from: "2026-11-01", to: "2026-11-30", type: "late_reschedule", user: "  ana ", ruleVersion: "2", page: "3", pageSize: "10",
    });
    expect(calls[1].args).toEqual(["lab_x", { from: "2026-11-01", to: "2026-11-30", type: "late_reschedule", user: "ana", ruleVersion: 2 }, { limit: 10, offset: 20 }]);
  });

  it("logs who consulted, when, with which filters and how many records, after reading and without personal data", async () => {
    const { calls, lateEvents } = setup();
    await lateEvents.execute(admin, "1", { user: "ana", from: "2026-11-01", to: "2026-11-30" });
    expect(calls.map((call) => call.name)).toEqual(["transaction", "findLateEvents", "audit"]);
    const [schema, actorId, action, detail, now] = calls[2].args as [string, string, string, Record<string, unknown>, Date];
    expect([schema, actorId, action, now]).toEqual(["lab_x", "7", "report.late_events.read", NOW]);
    expect(detail).toEqual({
      filters: { from: "2026-11-01", to: "2026-11-30", type: null, user: "ana", ruleVersion: null },
      records: 1, total: 41, page: 1, pageSize: 25,
    });
    expect(JSON.stringify(detail).includes("unal.edu.co")).toBe(false);
  });

  it("fails, and therefore rolls the read back, when the consultation cannot be logged", async () => {
    const { lateEvents } = setup({ auditFails: true });
    await expect(lateEvents.execute(admin, "1", {})).rejects.toThrow("audit failed");
  });

  it("is only available to the administrator of that laboratory, and reads and logs nothing otherwise", async () => {
    const { calls, lateEvents } = setup();
    await expect(lateEvents.execute({ userId: "7", role: "student" }, "1", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(lateEvents.execute({ userId: "9", role: "laboratory_admin" }, "1", {})).rejects.toBeInstanceOf(NotFoundException);
    await expect(lateEvents.execute(admin, "2", {})).rejects.toBeInstanceOf(NotFoundException);
    expect(calls.map((call) => call.name)).toEqual(["transaction", "transaction", "transaction"]);
  });

  it("rejects invalid filters in Spanish before reading anything", async () => {
    const { calls, lateEvents } = setup();
    const bad = async (query: Record<string, string>, message: string) => {
      await expect(lateEvents.execute(admin, "1", query)).rejects.toThrow(message);
      await expect(lateEvents.execute(admin, "1", query)).rejects.toBeInstanceOf(BadRequestException);
    };
    await bad({ type: "no_show" }, "tipo de incumplimiento válido");
    await bad({ ruleVersion: "0" }, "versión de reglas válida");
    await bad({ ruleVersion: "abc" }, "versión de reglas válida");
    await bad({ ruleVersion: "40000" }, "versión de reglas válida");
    await bad({ page: "0" }, "página válida");
    await bad({ pageSize: "101" }, "entre 1 y 100");
    await bad({ from: "2026-13-40", to: "2026-12-01" }, "fechas válidas");
    await bad({ from: "2026-12-02", to: "2026-12-01" }, "no puede ser posterior");
    await bad({ from: "2026-01-01", to: "2026-12-01" }, "no puede superar 186");
    await bad({ user: "x".repeat(101) }, "no puede superar 100");
    expect(calls.filter((call) => call.name !== "transaction").length).toBe(0);
  });

  it("treats a blank search as no filter", async () => {
    const { calls, lateEvents } = setup();
    await lateEvents.execute(admin, "1", { user: "   " });
    expect((calls[1].args[1] as { user: string | null }).user).toBeNull();
  });
});

describe("follow-up users report", () => {
  it("lists every note by default and logs the consultation", async () => {
    const { calls, followUp } = setup();
    const result = await followUp.execute(admin, "1", {});
    expect(calls.map((call) => call.name)).toEqual(["transaction", "findFollowUpUsers", "audit"]);
    expect(calls[1].args).toEqual(["lab_x", { status: null, user: null }, { limit: 25, offset: 0 }]);
    expect((calls[2].args as unknown[])[2]).toBe("report.follow_up_users.read");
    expect(result.items[0].status).toBe("active");
  });

  it("filters by note state and user", async () => {
    const { calls, followUp } = setup();
    await followUp.execute(admin, "1", { status: "exhausted", user: "ana", page: "2", pageSize: "5" });
    expect(calls[1].args).toEqual(["lab_x", { status: "exhausted", user: "ana" }, { limit: 5, offset: 5 }]);
  });

  it("rejects an unknown state and a non-administrator", async () => {
    const { calls, followUp } = setup();
    await expect(followUp.execute(admin, "1", { status: "closed" })).rejects.toThrow("estado de nota válido");
    await expect(followUp.execute({ userId: "7", role: "student" }, "1", {})).rejects.toBeInstanceOf(ForbiddenException);
    expect(calls.filter((call) => call.name !== "transaction").length).toBe(0);
  });
});