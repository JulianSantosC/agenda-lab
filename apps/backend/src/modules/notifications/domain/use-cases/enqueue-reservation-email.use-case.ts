import { Injectable } from "@nestjs/common";
import type { QueryExecutorProvider } from "kysely";
import { readAppBaseUrl } from "../../../../configuration";
import { EmailOutboxRepository } from "../../persistence/email-outbox.repository";
import {
  buildCalendarUid,
  formatReferenceCode,
  type ReservationEmailEvent,
  type ReservationEmailPayload,
} from "../reservation-email";

const EXPECTED_STATUS: Record<ReservationEmailEvent, string> = {
  confirmed: "confirmed",
  cancelled_by_user: "cancelled_by_user",
  cancelled_by_lab: "cancelled_by_lab",
  admin_approved: "pending_approval",
  rejected: "rejected",
  expired: "expired",
  rescheduled: "confirmed",
  instructor_approved: "pending_approval",
  instructor_rejected: "rejected",
  reminder: "confirmed",
  waitlist_pending: "pending_approval",
  booking_pending: "pending_approval",
};

const DEFAULT_CANCELLATION_NOTICE_MS = 24 * 60 * 60 * 1000;

export interface EnqueueReservationEmailInput {
  schema: string;
  reservationId: string;
  event: ReservationEmailEvent;
  includeCalendar?: boolean;
  reason?: string | null;
  pendingReviews?: string[];
  cancellation?: ReservationEmailPayload["cancellation"];
  rescheduling?: Omit<NonNullable<ReservationEmailPayload["rescheduling"]>, "pending">;
}

// HU-30 / HU-32. Call it with the SAME transaction that changes the reservation status:
// if the transaction rolls back no email is queued, and if it commits the email is guaranteed.
@Injectable()
export class EnqueueReservationEmailUseCase {
  constructor(private readonly outbox: EmailOutboxRepository) {}

  async execute(executor: QueryExecutorProvider, input: EnqueueReservationEmailInput): Promise<boolean> {
    if (!/^\d+$/.test(input.reservationId)) throw new Error("reservationId must be a numeric id.");

    const snapshot = await this.outbox.loadReservationSnapshot(executor, input.schema, input.reservationId);
    if (!snapshot) throw new Error(`Reservation ${input.reservationId} does not exist.`);
    if (snapshot.status !== EXPECTED_STATUS[input.event] &&
        !((input.event === "admin_approved" || input.event === "instructor_approved") && snapshot.status === "pending_training_approval") &&
        !(input.event === "rescheduled" && snapshot.status === "pending_approval")) {
      throw new Error(`Reservation ${input.reservationId} is "${snapshot.status}", not ready for "${input.event}".`);
    }
    if (!snapshot.recipientActive) return false;
    // The reminder always shows the cancellation deadline, even when none is stored on the reservation.
    const cancellationDeadline = snapshot.cancellationDeadline ??
      (input.event === "reminder" ? new Date(snapshot.startsAt.getTime() - DEFAULT_CANCELLATION_NOTICE_MS) : null);

    const payload: ReservationEmailPayload = {
      event: input.event,
      recipient: { email: snapshot.recipientEmail, fullName: snapshot.recipientName },
      reservation: {
        referenceCode: snapshot.reference ?? formatReferenceCode(snapshot.laboratoryCode, input.reservationId),
        calendarUid: buildCalendarUid(input.schema, input.reservationId),
        calendarRevision: snapshot.revision,
        activityName: snapshot.activityName,
        laboratoryName: snapshot.laboratoryName,
        laboratoryLocation: snapshot.laboratoryLocation,
        startsAt: snapshot.startsAt.toISOString(),
        endsAt: snapshot.endsAt.toISOString(),
        attendees: snapshot.attendees,
        cancellationDeadline: cancellationDeadline?.toISOString() ?? null,
        rescheduleDeadline: snapshot.rescheduleDeadline?.toISOString() ?? null,
        url: `${readAppBaseUrl()}/${snapshot.isGroup ? "practices" : "reservations"}?laboratoryId=${snapshot.laboratoryId}&reservationId=${input.reservationId}`,
      },
      reason: input.reason?.trim() || null,
      pendingReviews: input.pendingReviews,
      includeCalendar: input.includeCalendar,
      cancellation: input.cancellation,
      rescheduling: input.rescheduling && { ...input.rescheduling, pending: snapshot.status === "pending_approval" },
    };

    return this.outbox.enqueue(executor, input.schema, {
      dedupeKey: `reservation:${input.reservationId}:${input.event}${snapshot.revision ? `:${snapshot.revision}` : ""}`,
      event: input.event,
      reservationId: input.reservationId,
      payload,
    });
  }
}
