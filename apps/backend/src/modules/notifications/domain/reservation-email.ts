export const RESERVATION_EMAIL_EVENTS = ["confirmed", "cancelled_by_user", "cancelled_by_lab", "admin_approved", "rejected", "expired", "rescheduled", "instructor_approved", "instructor_rejected", "reminder", "waitlist_pending", "booking_pending"] as const;

export type ReservationEmailEvent = (typeof RESERVATION_EMAIL_EVENTS)[number];

export interface ReservationEmailPayload {
  includeCalendar?: boolean;
  event: ReservationEmailEvent;
  recipient: { email: string; fullName: string };
  reservation: {
    referenceCode: string;
    calendarUid: string;
    calendarRevision?: number;
    activityName: string;
    laboratoryName: string;
    laboratoryLocation: string;
    startsAt: string;
    endsAt: string;
    attendees: number | null;
    cancellationDeadline: string | null;
    rescheduleDeadline: string | null;
    url: string;
  };
  reason: string | null;
  pendingReviews?: string[];
  rescheduling?: { late: boolean; pending: boolean; previousStartsAt: string; previousEndsAt: string };
  cancellation?: { type: "on_time" | "late"; includeCalendar: boolean };
}

export function formatReferenceCode(laboratoryCode: string, reservationId: string): string {
  return `${laboratoryCode.trim().toUpperCase()}-${reservationId.padStart(6, "0")}`;
}

export function buildCalendarUid(schema: string, reservationId: string): string {
  return `reservation-${schema}-${reservationId}@agendalab`;
}
