import { Injectable } from "@nestjs/common";
import { AvailabilityRepository } from "../persistence/availability.repository";

export interface AvailabilityQuery {
  laboratoryId: string;
  activityId: string;
  from: Date;
  to: Date;
  attendees?: number;
  includeWaitlist?: boolean;
  studentId?: string;
}

export const waitlistTypes = ["availability", "incomplete_minimum"] as const;
export type WaitlistType = typeof waitlistTypes[number];
export const slotUnavailableReasons = ["minimum_notice", "maximum_notice", "daily_reservation_limit", "insufficient_capacity"] as const;
export type SlotUnavailableReason = typeof slotUnavailableReasons[number];
export const activityBookingReasons = ["activity_inactive", "training_required"] as const;
export type ActivityBookingReason = typeof activityBookingReasons[number];

export interface BookingContext {
  activityReason: ActivityBookingReason | null;
  dailyLimit: number | null;
  requiresFollowUpReview: boolean;
}

export interface AvailableSlot {
  id: string;
  startsAt: Date;
  endsAt: Date;
  availableAttendees: number;
  waitlistType?: WaitlistType | null;
  unavailableReason?: SlotUnavailableReason;
}

export interface Availability {
  slots: AvailableSlot[];
  nextAvailableDate: string | null;
  booking?: BookingContext;
}

@Injectable()
export class AvailabilityService {
  constructor(private readonly repository: AvailabilityRepository) {}

  async list(query: AvailabilityQuery): Promise<Availability> {
    const { from, to, attendees } = query;
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from >= to) {
      throw new RangeError("Availability requires a nonempty time range.");
    }
    if (attendees !== undefined && (!Number.isInteger(attendees) || attendees < 1 || attendees > 32_767)) {
      throw new RangeError("Attendee count must be a positive small integer.");
    }

    const { rows, booking } = await this.repository.findBookableSlots(query);
    const slots: AvailableSlot[] = [];
    let nextAvailableDate: string | null = null;
    for (const { localDate, waitlistType, unavailableReason, ...slot } of rows) {
      if (slot.startsAt >= to) {
        if (!slots.some((item) => !item.unavailableReason)) nextAvailableDate = localDate;
        break;
      }
      slots.push({ ...slot, ...(query.includeWaitlist && { waitlistType: waitlistType ?? null }),
        ...(unavailableReason && { unavailableReason }) });
    }
    return { slots, nextAvailableDate, ...(booking && { booking }) };
  }
}
