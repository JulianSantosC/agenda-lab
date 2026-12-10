import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { isLaboratoryAdmin, type InstitutionalActor } from "../../identity/domain/services/user-identity.service";
import { ReservationRepository } from "../../reservations/persistence/reservation.repository";
import type { WaitlistType } from "../../scheduling/domain/availability.service";
import { AvailabilityRepository } from "../../scheduling/persistence/availability.repository";
import { type LaboratoryWaitlistFilter, type LaboratoryWaitlistRequest, WaitlistRepository } from "../persistence/waitlist.repository";

export interface LaboratoryWaitlistGroup {
  activityId: string;
  activityName: string;
  timeSlotId: string;
  startsAt: Date;
  endsAt: Date;
  type: WaitlistType;
  requests: LaboratoryWaitlistRequest[];
  metrics: { availableAttendees: number; pendingRequests: number } |
    { accumulatedAttendees: number; missingAttendees: number } | null;
}

@Injectable()
export class LaboratoryWaitlistService {
  constructor(private readonly entries: WaitlistRepository, private readonly reservations: ReservationRepository,
    private readonly availability: AvailabilityRepository) {}

  list(laboratoryId: string, actor: InstitutionalActor, filter: LaboratoryWaitlistFilter) {
    if (!isLaboratoryAdmin(actor.role)) {
      throw new ForbiddenException("Su rol no permite consultar las listas de espera del laboratorio.");
    }

    return this.reservations.transaction(async (transaction) => {
      const lab = await this.reservations.laboratory(transaction, laboratoryId);
      if (!lab?.administratorIds.includes(actor.userId)) throw new NotFoundException("No encontramos un laboratorio a su cargo.");

      const now = await this.reservations.clock(transaction);
      const entries = await this.entries.listLaboratory(transaction, lab.schema_name, filter, now);
      const groups = new Map<string, { group: LaboratoryWaitlistGroup; minimumAttendees: number }>();
      for (const { activityId, activityName, timeSlotId, startsAt, endsAt, type, minimumAttendees, ...request } of entries) {
        const key = `${timeSlotId}:${type}`;
        let grouped = groups.get(key);
        if (!grouped) {
          grouped = { group: { activityId, activityName, timeSlotId, startsAt, endsAt, type, requests: [], metrics: null }, minimumAttendees };
          groups.set(key, grouped);
        }
        grouped.group.requests.push(request);
      }

      const results: LaboratoryWaitlistGroup[] = [];
      for (const { group, minimumAttendees } of groups.values()) {
        if (filter.view === "active") {
          if (group.type === "availability") {
            const { activityId, timeSlotId, startsAt, endsAt } = group;
            const [slot] = lab.status === "active" && lab.max_capacity > 0
              ? await this.availability.findSlots(transaction, lab, { activityId, from: startsAt, to: endsAt, includeWaitlist: true }, now, timeSlotId)
              : [];
            group.metrics = { availableAttendees: slot?.availableAttendees ?? 0, pendingRequests: group.requests.length };
          } else {
            const accumulatedAttendees = group.requests.reduce((sum, request) => sum + (request.attendees ?? 0), 0);
            group.metrics = { accumulatedAttendees, missingAttendees: Math.max(0, minimumAttendees - accumulatedAttendees) };
          }
        }
        results.push(group);
      }
      await this.entries.auditLaboratoryRead(transaction, { ...lab, id: laboratoryId }, actor.userId, filter, now);
      return results;
    }, "repeatable read");
  }
}
