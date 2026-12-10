import { BadRequestException } from "@nestjs/common";

// Helpers shared by the report use cases. Dates are calendar dates in Colombia time (YYYY-MM-DD),
// which has no daylight saving, so a fixed UTC-5 offset is exact.
const COLOMBIA_OFFSET_MS = 5 * 3_600_000;
const DAY_MS = 86_400_000;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export const MAX_RANGE_DAYS = 186;
export const DEFAULT_RANGE_DAYS = 30;

export const colombiaDate = (instant: Date) => new Date(instant.getTime() - COLOMBIA_OFFSET_MS).toISOString().slice(0, 10);

export const addDays = (date: string, days: number) =>
  new Date(new Date(`${date}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);

// An impossible date such as 2026-13-40 gives an invalid Date, whose toISOString() would throw, so it is checked first.
function isRealDate(value: string) {
  if (!datePattern.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Throws a Spanish message when the period is not a real, ordered range of at most MAX_RANGE_DAYS days.
// `label` names the period in the message, for example "de comparación".
export function assertPeriod(from: string, to: string, label = "") {
  const suffix = label ? ` ${label}` : "";
  if (!isRealDate(from) || !isRealDate(to)) throw new BadRequestException(`Ingrese fechas válidas para el periodo${suffix}.`);
  if (from > to) throw new BadRequestException(`La fecha inicial del periodo${suffix} no puede ser posterior a la final.`);
  const days = (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / DAY_MS;
  if (days >= MAX_RANGE_DAYS) throw new BadRequestException(`El periodo${suffix} no puede superar ${MAX_RANGE_DAYS} días.`);
}