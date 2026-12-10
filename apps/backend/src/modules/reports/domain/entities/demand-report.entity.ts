/*
 * HU-43: demand by activity and peak hours.
 * Reservations are counted in three groups by their approval state; cancelled reservations and the ones still waiting
 * for a spot (they belong to the waitlist) are not demand that was served. The waitlist is reported apart, split by cause
 * (no capacity vs minimum not reached), and those two causes are never added together.
 */

// Reservations of one activity whose slot date falls in the period, by approval state.
export type DemandFact = {
  activityId: string;
  activityName: string;
  active: boolean;
  confirmed: number;
  pendingApproval: number;
  notApproved: number;
};

// Confirmed reservations of one calendar day starting at one hour (0-23). `date` is YYYY-MM-DD.
export type HourFact = { date: string; hour: number; reservations: number };

// Waitlist requests that were not served, by activity and cause.
export type UnmetFact = { activityId: string; activityName: string; noCapacity: number; minimumNotReached: number };

export type RankedActivity = {
  // Competition ranking: activities with the same total share the position (1, 2, 2, 4).
  position: number;
  activityId: string;
  activityName: string;
  active: boolean;
  reservations: number;
  confirmed: number;
  pendingApproval: number;
  notApproved: number;
  // Percentage of all reservations of the period; null ("Sin datos") when the period has none.
  share: number | null;
};

export type DemandTotals = { reservations: number; confirmed: number; pendingApproval: number; notApproved: number };

export type HeatCell = { weekday: number; hour: number; reservations: number };

export type HeatMap = {
  // ISO weekdays that have data, 1 = Monday ... 7 = Sunday, and every hour from the first to the last one with data.
  weekdays: number[];
  hours: number[];
  cells: HeatCell[];
  max: number;
};

export type Peak = { hours: number[]; reservations: number };

export type PeakHours = {
  byWeekday: ({ weekday: number } & Peak)[];
  byDay: ({ date: string } & Peak)[];
};

export type UnmetDemand = {
  noCapacity: number;
  minimumNotReached: number;
  byActivity: UnmetFact[];
};

export type DemandReport = {
  period: { from: string; to: string };
  filters: { activityId: string | null };
  totals: DemandTotals;
  ranking: RankedActivity[];
  heatMap: HeatMap;
  peaks: PeakHours;
  unmet: UnmetDemand;
};
