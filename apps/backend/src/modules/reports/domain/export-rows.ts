import type { CsvCell } from "./csv";
import { definitionOf, followUpStatusNames, lateEventTypeNames, NO_DATA, reservationStatusNames } from "./export-catalog";
import type { DemandReport } from "./entities/demand-report.entity";
import type { FollowUpUser, LateEvent } from "./entities/compliance-report.entity";
import type { ExportKind, ExportTable, ReservationExportRow } from "./entities/export.entity";
import type { NoShowReport } from "./entities/no-show-report.entity";
import type { OccupancyReport } from "./entities/occupancy-report.entity";

const COLOMBIA_OFFSET_MS = 5 * 3_600_000;

// Colombia has no daylight saving, so a fixed UTC-5 offset is exact.
const colombiaIso = (instant: Date) => new Date(instant.getTime() - COLOMBIA_OFFSET_MS).toISOString();
export const colombiaDate = (instant: Date) => colombiaIso(instant).slice(0, 10);
export const colombiaTime = (instant: Date) => colombiaIso(instant).slice(11, 16);
export const colombiaDateTime = (instant: Date) => `${colombiaDate(instant)} ${colombiaTime(instant)}`;

// A figure without evidence is "Sin datos", never 0.
const orNoData = (value: number | null): CsvCell => (value === null ? NO_DATA : value);

function table(kind: ExportKind, rows: CsvCell[][]): ExportTable {
  return { headers: definitionOf(kind).columns.map((column) => column.header), rows };
}

export function reservationRows(items: ReservationExportRow[]) {
  return table("reservations", items.map((item) => [
    item.reference, item.date, item.startTime, item.endTime, item.activityName, item.ruleVersion,
    reservationStatusNames[item.status] ?? item.status, item.userName, item.userEmail,
    item.registeredAttendees, item.actualAttendees, colombiaDateTime(item.createdAt),
  ]));
}

export function occupancyRows(report: Pick<OccupancyReport, "bySlot">) {
  return table("occupancy", report.bySlot.map((slot) => [
    slot.date, colombiaTime(slot.startsAt), colombiaTime(slot.endsAt), slot.activities.join(", "),
    slot.status === "upcoming" ? "Próxima" : "Terminada", slot.reservedAttendees, slot.reservedPercent,
    orNoData(slot.verifiedAttendees), orNoData(slot.verifiedPercent), slot.pendingVerification,
  ]));
}

export function noShowRows(report: Pick<NoShowReport, "base" | "comparison">) {
  const rows: CsvCell[][] = [];
  const add = (label: string, period: NonNullable<NoShowReport["comparison"]>) => {
    const line = (name: string, figures: { attended: number; noShow: number; unregistered: number; noShowRate: number | null }) =>
      rows.push([label, period.from, period.to, name, figures.attended, figures.noShow, figures.unregistered, orNoData(figures.noShowRate)]);
    line("Todas las actividades", period);
    period.byActivity.forEach((activity) => line(activity.activityName, activity));
  };
  add("Base", report.base);
  if (report.comparison) add("Comparación", report.comparison);
  return table("no-show", rows);
}

export function demandRows(report: Pick<DemandReport, "ranking" | "unmet">) {
  const unmet = new Map(report.unmet.byActivity.map((row) => [row.activityId, row]));
  const rows: CsvCell[][] = report.ranking.map((row) => [
    row.reservations === 0 ? null : row.position, row.activityName, row.reservations, row.confirmed, row.pendingApproval, row.notApproved,
    orNoData(row.share), unmet.get(row.activityId)?.noCapacity ?? 0, unmet.get(row.activityId)?.minimumNotReached ?? 0,
  ]);
  // An activity with waitlist requests but no reservations in the period is still part of the demand.
  const ranked = new Set(report.ranking.map((row) => row.activityId));
  for (const row of report.unmet.byActivity) {
    if (!ranked.has(row.activityId)) rows.push([null, row.activityName, 0, 0, 0, 0, orNoData(report.ranking.some((item) => item.reservations > 0) ? 0 : null), row.noCapacity, row.minimumNotReached]);
  }
  return table("demand", rows);
}

export function lateEventRows(items: LateEvent[]) {
  return table("late-events", items.map((item) => [
    colombiaDateTime(item.occurredAt), lateEventTypeNames[item.type], item.userName, item.userEmail,
    item.reservationReference, item.activityName, item.ruleVersion,
  ]));
}

export function followUpRows(items: FollowUpUser[]) {
  return table("follow-up-users", items.map((item) => [
    item.userName, item.userEmail, followUpStatusNames[item.status], item.remainingReviews, colombiaDate(item.createdAt),
    item.origins.lateCancellation, item.origins.lateReschedule, item.origins.noShow,
  ]));
}