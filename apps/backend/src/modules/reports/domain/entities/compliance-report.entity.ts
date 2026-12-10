/*
 * HU-44: late cancellations and reschedulings, and users with a follow-up note.
 * Both lists show personal data (name and institutional email), so they are only read through use cases
 * that restrict access to the laboratory administrator and log every consultation.
 */

export const lateEventTypes = ["late_cancellation", "late_reschedule"] as const;
export type LateEventType = (typeof lateEventTypes)[number];

export const followUpStatuses = ["active", "exhausted"] as const;
export type FollowUpStatus = (typeof followUpStatuses)[number];

// One non-compliance event: a cancellation or a rescheduling made after the allowed notice.
export type LateEvent = {
  id: string;
  type: LateEventType;
  occurredAt: Date;
  reservationId: string;
  reservationReference: string | null;
  activityName: string;
  userId: string;
  userName: string;
  userEmail: string;
  // Version of the activity rules the reservation was booked under; null when it cannot be determined.
  ruleVersion: number | null;
};

// Filters of the late events list. Dates are calendar dates in Colombia time (YYYY-MM-DD), both included.
export type LateEventFilter = {
  from: string;
  to: string;
  type: LateEventType | null;
  // Text searched in the user's name and email.
  user: string | null;
  ruleVersion: number | null;
};

export type FollowUpUser = {
  noteId: string;
  userId: string;
  userName: string;
  userEmail: string;
  createdAt: Date;
  // Reviews of future reservations the note still imposes (it starts at 3).
  remainingReviews: number;
  // active: it still requires reviews. exhausted: all its reviews were used.
  status: FollowUpStatus;
  // The events that originated the note, by type.
  origins: { lateCancellation: number; lateReschedule: number; noShow: number };
};

export type FollowUpUserFilter = {
  status: FollowUpStatus | null;
  user: string | null;
};

export type Page = { limit: number; offset: number };

export type PageResult<T> = { items: T[]; total: number };