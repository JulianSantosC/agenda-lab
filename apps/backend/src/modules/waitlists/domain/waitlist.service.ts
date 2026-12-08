import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { ReservationService } from "../../reservations/domain/reservation.service";
import { ReservationRepository, type ReservationTransaction } from "../../reservations/persistence/reservation.repository";
import { type WaitlistEntry, type WaitlistInput, WaitlistRepository } from "../persistence/waitlist.repository";

@Injectable()
export class WaitlistService {
  constructor(private readonly entries: WaitlistRepository, private readonly reservations: ReservationRepository,
    private readonly booking: ReservationService) {}

  join(laboratoryId: string, userId: string, input: WaitlistInput, key: string) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.lockLaboratory(transaction, laboratoryId, userId);
      const now = await this.reservations.clock(transaction);
      const [existing] = await this.entries.find(transaction, lab, userId, now, { operationId: key });
      if (existing) {
        const matches = existing.activityId === input.activityId && existing.timeSlotId === input.timeSlotId &&
          existing.attendees === input.attendees && existing.type === input.type && existing.acceptsOtherSlot === input.acceptsOtherSlot;
        if (!matches) throw new ConflictException("Esta operación ya se usó con otros datos.");
        await this.entries.audit(transaction, lab.schema_name, userId, "waitlist.read", existing.id);
        return { entry: existing, created: false };
      }
      const { summary } = await this.booking.validateWaitlist(transaction, lab, userId, input);
      const joinedAt = await this.reservations.clock(transaction);
      if (summary.startsAt <= joinedAt) throw new ConflictException("La franja ya comenzó. Elija otra franja.");
      const id = await this.entries.insert(transaction, lab.schema_name, userId, input, key, joinedAt);
      await this.entries.audit(transaction, lab.schema_name, userId, "waitlist.joined", id);
      const [entry] = await this.entries.find(transaction, lab, userId, joinedAt, { id });
      return { entry, created: true };
    });
  }

  list(userId: string) {
    return this.reservations.transaction(async (transaction) => {
      const now = await this.reservations.clock(transaction);
      const own: WaitlistEntry[] = [];
      for (const lab of await this.entries.laboratories(transaction)) {
        own.push(...await this.entries.find(transaction, lab, userId, now));
        await this.entries.audit(transaction, lab.schema_name, userId, "waitlist.list_read", null);
      }
      return own.sort((left, right) => left.startsAt.getTime() - right.startsAt.getTime());
    });
  }

  withdraw(laboratoryId: string, id: string, userId: string) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await this.lockLaboratory(transaction, laboratoryId, userId);
      const now = await this.reservations.clock(transaction);
      const [entry] = await this.entries.find(transaction, lab, userId, now, { id });
      if (!entry) throw new NotFoundException("No encontramos la solicitud en lista de espera.");
      if (entry.status === "withdrawn") {
        await this.entries.audit(transaction, lab.schema_name, userId, "waitlist.read", id);
        return entry;
      }
      if (entry.status !== "waiting") throw new ConflictException("Esta solicitud ya no está en espera. Consulte su estado en Mis reservas.");
      await this.entries.withdraw(transaction, lab.schema_name, id);
      await this.entries.audit(transaction, lab.schema_name, userId, "waitlist.withdrawn", id);
      return { ...entry, status: "withdrawn" as const, position: null };
    });
  }

  async expire() {
    const laboratories = await this.reservations.transaction((transaction) => this.entries.laboratories(transaction));
    for (const { id } of laboratories) {
      await this.reservations.transaction(async (transaction) => {
        const lab = await this.reservations.laboratory(transaction, id, true);
        if (lab) await this.entries.expire(transaction, lab.schema_name, await this.reservations.clock(transaction));
      });
    }
  }

  private async lockLaboratory(transaction: ReservationTransaction, id: string, userId: string) {
    await this.reservations.lockStudent(transaction, userId);
    const lab = await this.reservations.laboratory(transaction, id, true);
    if (!lab) throw new NotFoundException("No encontramos el laboratorio.");
    return { ...lab, id };
  }
}
