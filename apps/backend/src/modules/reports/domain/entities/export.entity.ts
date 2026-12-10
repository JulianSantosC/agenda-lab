/*
 * HU-45: exports of the laboratory reports to CSV.
 * Every export is described here (columns, filters, whether it carries personal data) so the same description
 * documents the file on screen and builds its header.
 */
import type { CsvCell } from "../csv";

export const exportKinds = ["reservations", "occupancy", "no-show", "demand", "late-events", "follow-up-users"] as const;
export type ExportKind = (typeof exportKinds)[number];

export const reservationStatuses = [
  "pending_training_approval", "pending_spot_availability", "pending_approval", "confirmed", "in_progress", "completed",
  "no_show", "cancelled_by_user", "cancelled_by_lab", "rejected", "expired",
] as const;
export type ReservationStatus = (typeof reservationStatuses)[number];

export type ExportColumn = { header: string; description: string };

export type ExportDefinition = {
  kind: ExportKind;
  title: string;
  description: string;
  // File name without extension; the period and the date are appended.
  filename: string;
  // True when the file contains names or emails: only then the export is considered a personal data consultation.
  personalData: boolean;
  // Filters the export accepts: `label` is what the person sees on screen, `parameter` is the query parameter behind it.
  filters: { label: string; parameter: string; description: string }[];
  columns: ExportColumn[];
};

export type ExportFile = { filename: string; content: string; rows: number };

// A reservation of the laboratory with the person who booked it.
export type ReservationExportRow = {
  reference: string | null;
  // Calendar date and times of the slot (YYYY-MM-DD, HH:MM), which are stored without time zone.
  date: string;
  startTime: string;
  endTime: string;
  activityName: string;
  ruleVersion: number | null;
  status: ReservationStatus;
  userName: string;
  userEmail: string;
  registeredAttendees: number | null;
  actualAttendees: number | null;
  createdAt: Date;
};

export type ExportFilter = {
  from: string;
  to: string;
  activityId: string | null;
  status: ReservationStatus | null;
};

export type ExportTable = { headers: string[]; rows: CsvCell[][] };