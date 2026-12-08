import { Injectable } from "@nestjs/common";
import { AvailabilityRepository } from "../persistence/availability.repository";

export interface AvailabilityQuery {
  laboratoryId: string;
  activityId: string;
  from: Date;
  to: Date;
  attendees?: number;
  includeWaitlist?: boolean;
}

export const waitlistTypes = ["availability", "incomplete_minimum"] as const;
export type WaitlistType = typeof waitlistTypes[number];

export interface AvailableSlot {
  id: string;
  startsAt: Date;
  endsAt: Date;
  availableAttendees: number;
  waitlistType?: WaitlistType | null;
}

export interface Availability {
  slots: AvailableSlot[];
  nextAvailableDate: string | null;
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

    const rows = await this.repository.findBookableSlots(query);
    const slots: AvailableSlot[] = [];
    let nextAvailableDate: string | null = null;
    for (const { localDate, waitlistType, ...slot } of rows) {
      if (slot.startsAt >= to) {
        if (!slots.length) nextAvailableDate = localDate;
        break;
      }
      slots.push(query.includeWaitlist ? { ...slot, waitlistType: waitlistType ?? null } : slot);
    }
    return { slots, nextAvailableDate };
  }
}
