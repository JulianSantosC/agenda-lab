/*
 * HU-41: occupancy dashboard of a laboratory.
 * Three measures are kept apart and never mixed: verified time occupancy, reserved capacity occupancy
 * and verified capacity occupancy. A measure without evidence is null ("Sin datos"), never 0.
 */

// Facts about one time slot of one activity inside the requested period.
export type SlotFact = {
  slotId: string;
  activityId: string;
  activityName: string;
  // Calendar date in Colombia time (YYYY-MM-DD).
  date: string;
  startsAt: Date;
  endsAt: Date;
  // People registered in the confirmed reservations of the slot.
  reservedAttendees: number;
  // People recorded as present in those reservations (an unrecorded reservation counts as 0).
  verifiedAttendees: number;
  // Confirmed reservations of the slot (confirmed, in progress, completed or no-show).
  confirmedReservations: number;
  // Confirmed reservations whose attendance was never recorded.
  unverifiedReservations: number;
};

// A block that closes the laboratory (activityId null) or one activity.
export type BlockFact = {
  activityId: string | null;
  startsAt: Date;
  endsAt: Date;
};

export type OccupancyGroup = {
  // Slot windows (same date and time) in the group, and how many already have complete attendance evidence.
  windows: number;
  windowsWithEvidence: number;
  reservedCapacity: {
    percent: number | null;
    attendees: number;
    capacity: number;
  };
  verifiedCapacity: {
    percent: number | null;
    attendees: number | null;
    capacity: number | null;
  };
  verifiedTime: {
    percent: number | null;
    usedHours: number | null;
    availableHours: number | null;
  };
};

export type OccupancySlot = {
  date: string;
  startsAt: Date;
  endsAt: Date;
  activities: string[];
  status: "upcoming" | "ended";
  reservedAttendees: number;
  reservedPercent: number;
  // Null while the slot has not ended or while some confirmed reservation has no recorded attendance.
  verifiedAttendees: number | null;
  verifiedPercent: number | null;
  pendingVerification: number;
};

export type OccupancyReport = {
  capacity: number;
  summary: OccupancyGroup;
  byActivity: ({ activityId: string; activityName: string } & OccupancyGroup)[];
  byDay: ({ date: string } & OccupancyGroup)[];
  bySlot: OccupancySlot[];
};