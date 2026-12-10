import type {
  BlockFact, OccupancyGroup, OccupancyReport, OccupancySlot, SlotFact,
} from "./entities/occupancy-report.entity";

const HOUR_MS = 3_600_000;

type Interval = [number, number];
type Window = {
  date: string;
  startsAt: Date;
  endsAt: Date;
  facts: SlotFact[];
  reserved: number;
  verified: number;
  pending: number;
  ended: boolean;
  // Attendance evidence is complete: the window ended and every confirmed reservation was verified.
  hasEvidence: boolean;
};

const round1 = (value: number) => Math.round(value * 10) / 10;
const percent = (numerator: number, denominator: number) => denominator > 0 ? round1((numerator / denominator) * 100) : null;
const hours = (milliseconds: number) => Math.round((milliseconds / HOUR_MS) * 100) / 100;

// Merges overlapping intervals so shared time is never counted twice.
function union(intervals: Interval[]): Interval[] {
  const merged: Interval[] = [];
  for (const [start, end] of [...intervals].sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

function subtract(interval: Interval, blocks: Interval[]): Interval[] {
  let remaining: Interval[] = [interval];
  for (const [blockStart, blockEnd] of blocks) {
    remaining = remaining.flatMap(([start, end]) => {
      if (blockEnd <= start || blockStart >= end) return [[start, end] as Interval];
      const parts: Interval[] = [];
      if (blockStart > start) parts.push([start, blockStart]);
      if (blockEnd < end) parts.push([blockEnd, end]);
      return parts;
    });
  }
  return remaining;
}

const total = (intervals: Interval[]) => intervals.reduce((sum, [start, end]) => sum + (end - start), 0);

// Slots with the same date and time form one window: they share the laboratory capacity.
function buildWindows(facts: SlotFact[], now: Date): Window[] {
  const windows = new Map<string, Window>();
  for (const fact of facts) {
    const key = `${fact.startsAt.getTime()}/${fact.endsAt.getTime()}`;
    let window = windows.get(key);
    if (!window) {
      const ended = fact.endsAt <= now;
      window = { date: fact.date, startsAt: fact.startsAt, endsAt: fact.endsAt, facts: [], reserved: 0, verified: 0, pending: 0, ended, hasEvidence: false };
      windows.set(key, window);
    }
    window.facts.push(fact);
    window.reserved += fact.reservedAttendees;
    window.verified += fact.verifiedAttendees;
    window.pending += fact.unverifiedReservations;
  }
  for (const window of windows.values()) window.hasEvidence = window.ended && window.pending === 0;
  return [...windows.values()].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.endsAt.getTime() - b.endsAt.getTime());
}

function summarize(facts: SlotFact[], blocks: BlockFact[], capacity: number, now: Date): OccupancyGroup {
  const windows = buildWindows(facts, now);
  const evidence = windows.filter((window) => window.hasEvidence);

  const reservedAttendees = windows.reduce((sum, window) => sum + window.reserved, 0);
  const reservedCapacity = capacity * windows.length;
  const verifiedAttendees = evidence.reduce((sum, window) => sum + window.verified, 0);
  const verifiedCapacity = capacity * evidence.length;

  // Time measure: the full duration of a window with recorded attendance approximates the time used.
  // Overlapping windows are merged, and blocked time is not available time.
  let usedHours: number | null = null;
  let availableHours: number | null = null;
  let timePercent: number | null = null;
  if (evidence.length > 0) {
    const used = union(evidence.filter((window) => window.verified > 0).map((window): Interval => [window.startsAt.getTime(), window.endsAt.getTime()]));
    const available = union(evidence.flatMap((window) => window.facts.flatMap((fact) => {
      const applicable = blocks
        .filter((block) => block.activityId === null || block.activityId === fact.activityId)
        .map((block): Interval => [block.startsAt.getTime(), block.endsAt.getTime()]);
      return subtract([fact.startsAt.getTime(), fact.endsAt.getTime()], applicable);
    })));
    usedHours = hours(total(used));
    availableHours = hours(total(available));
    timePercent = total(available) > 0 ? Math.min(100, round1((total(used) / total(available)) * 100)) : null;
  }

  return {
    windows: windows.length,
    windowsWithEvidence: evidence.length,
    reservedCapacity: { percent: percent(reservedAttendees, reservedCapacity), attendees: reservedAttendees, capacity: reservedCapacity },
    verifiedCapacity: evidence.length === 0
      ? { percent: null, attendees: null, capacity: null }
      : { percent: percent(verifiedAttendees, verifiedCapacity), attendees: verifiedAttendees, capacity: verifiedCapacity },
    verifiedTime: { percent: timePercent, usedHours, availableHours },
  };
}

function groupBy<T>(items: T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const id = key(item);
    const group = groups.get(id);
    if (group) group.push(item);
    else groups.set(id, [item]);
  }
  return groups;
}

export function buildOccupancyReport(input: { capacity: number; facts: SlotFact[]; blocks: BlockFact[]; now: Date }): OccupancyReport {
  const { capacity, facts, blocks, now } = input;

  const bySlot: OccupancySlot[] = buildWindows(facts, now).map((window) => ({
    date: window.date,
    startsAt: window.startsAt,
    endsAt: window.endsAt,
    activities: [...new Set(window.facts.map((fact) => fact.activityName))].sort((a, b) => a.localeCompare(b, "es")),
    status: window.ended ? "ended" : "upcoming",
    reservedAttendees: window.reserved,
    reservedPercent: round1((window.reserved / capacity) * 100),
    verifiedAttendees: window.hasEvidence ? window.verified : null,
    verifiedPercent: window.hasEvidence ? round1((window.verified / capacity) * 100) : null,
    pendingVerification: window.ended ? window.pending : 0,
  }));

  return {
    capacity,
    summary: summarize(facts, blocks, capacity, now),
    byActivity: [...groupBy(facts, (fact) => fact.activityId)]
      .map(([activityId, group]) => ({ activityId, activityName: group[0].activityName, ...summarize(group, blocks, capacity, now) }))
      .sort((a, b) => a.activityName.localeCompare(b.activityName, "es")),
    byDay: [...groupBy(facts, (fact) => fact.date)]
      .map(([date, group]) => ({ date, ...summarize(group, blocks, capacity, now) }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    bySlot,
  };
}