import { randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { ReservationService } from "../../reservations/domain/reservation.service";
import { ReservationRepository, type Laboratory, type ReservationTransaction } from "../../reservations/persistence/reservation.repository";
import { type AllocationCandidate, type WaitlistEntry, type WaitlistInput, WaitlistRepository } from "../persistence/waitlist.repository";
import { firstWaitlistGroup } from "./waitlist-allocation";

type Quote = Awaited<ReturnType<ReservationService["validateWaitlistAllocation"]>>;
type Slot = Awaited<ReturnType<WaitlistRepository["targets"]>>[number];
type Candidate = AllocationCandidate & { attendees: number };
type QuotedCandidate = { candidate: Candidate; attendees: number; quote: Quote };

function overlaps(left: Slot, right: Slot) {
  return left.startsAt < right.endsAt && left.endsAt > right.startsAt;
}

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
          existing.attendees === input.attendees && existing.requestedType === input.type && existing.acceptsOtherSlot === input.acceptsOtherSlot;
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

  async allocate(reconcile = false) {
    const laboratories = await this.reservations.transaction((transaction) => this.entries.laboratories(transaction));
    let completed = true;
    let firstFailure: unknown;
    for (const { id, schema_name: schema } of laboratories) {
      try {
        const allocated = await this.reservations.transaction(async (transaction) => {
          const snapshot = await this.entries.candidates(transaction, schema, await this.reservations.clock(transaction));
          const users = new Set(snapshot.map(({ userId }) => userId));
          // Each booking operation takes user locks before the laboratory lock.
          for (const userId of Array.from(users).sort((left, right) => BigInt(left) < BigInt(right) ? -1 : 1)) {
            await this.reservations.lockStudent(transaction, userId);
          }
          const lab = await this.reservations.laboratory(transaction, id, true);
          if (!lab) return true;
          const now = await this.reservations.clock(transaction);
          const entries = await this.entries.candidates(transaction, schema, now);
          if (entries.some(({ userId }) => !users.has(userId))) return false;
          await this.assign(transaction, lab, entries, now, reconcile);
          return true;
        });
        completed = allocated && completed;
      } catch (error) {
        firstFailure ??= error;
      }
    }
    if (firstFailure) throw firstFailure;
    return completed;
  }

  private async assign(transaction: ReservationTransaction, lab: Laboratory, entries: AllocationCandidate[], now: Date,
    reconcile: boolean) {
    const schema = lab.schema_name;
    const releases = await this.entries.pendingReleases(transaction, schema);
    const candidates = new Map<string, { entry: Candidate; targets: Slot[] }>();
    for (const entry of entries) {
      if (entry.type === "availability" && !reconcile && releases.length === 0) continue;
      const targets = await this.entries.targets(transaction, schema, entry, now);
      if (entry.type === "availability" && !reconcile && !targets.some((target) => releases.some((release) => overlaps(target, release)))) continue;
      if (!entry.eligible || entry.attendees === null) {
        const reason = entry.eligible ? "La solicitud no tiene un número de asistentes registrado."
          : "La cuenta debe estar activa como estudiante y tener aceptada la política vigente.";
        await this.entries.reject(transaction, schema, entry, reason, now);
        continue;
      }
      candidates.set(entry.id, { entry: { ...entry, attendees: entry.attendees }, targets });
    }

    for (const { entry, targets } of candidates.values()) {
      if (entry.type !== "availability") continue;
      let reason: string | undefined;
      let compatible = false;
      for (const target of targets) {
        const result = await this.quote(transaction, lab, entry, target, now);
        if (typeof result === "string") { reason ??= result; continue; }
        compatible = true;
        if (!reconcile && target.id !== entry.timeSlotId && !releases.some((release) => overlaps(target, release))) continue;
        if (result.available < entry.attendees) continue;
        if (entry.attendees < result.minimum) {
          await this.entries.transfer(transaction, schema, entry);
          entry.type = "incomplete_minimum";
        } else {
          await this.convert(transaction, lab, [{ candidate: entry, attendees: entry.attendees, quote: result }]);
          candidates.delete(entry.id);
        }
        break;
      }
      if (!compatible && reason) {
        await this.entries.reject(transaction, schema, entry, reason, now);
        candidates.delete(entry.id);
      }
    }

    for (const { entry, targets } of candidates.values()) {
      if (entry.type !== "incomplete_minimum") continue;
      let reason: string | undefined;
      let compatible = false;
      for (const target of targets) {
        const quote = await this.quote(transaction, lab, entry, target, now);
        if (typeof quote === "string") { reason ??= quote; continue; }
        compatible = true;
        if (quote.available < quote.minimum || quote.available < entry.attendees) continue;
        const choices = [{ candidate: entry, attendees: entry.attendees, quote }];
        const users = new Set([entry.userId]);
        for (const { entry: other, targets: otherTargets } of candidates.values()) {
          if (other.type !== "incomplete_minimum" || other.activityId !== entry.activityId || users.has(other.userId) ||
              !otherTargets.some(({ id }) => id === target.id)) continue;
          const otherQuote = await this.quote(transaction, lab, other, target, now);
          if (typeof otherQuote === "string" || other.attendees > otherQuote.available) continue;
          choices.push({ candidate: other, attendees: other.attendees, quote: otherQuote });
          users.add(other.userId);
        }
        const group = firstWaitlistGroup(choices, quote.minimum, quote.available);
        if (group[0]?.candidate.id !== entry.id) continue;
        await this.convert(transaction, lab, group);
        for (const { candidate } of group) candidates.delete(candidate.id);
        break;
      }
      if (!compatible && reason) {
        await this.entries.reject(transaction, schema, entry, reason, now);
        candidates.delete(entry.id);
      }
    }
    await this.entries.clearReleases(transaction, schema);
  }

  private async quote(transaction: ReservationTransaction, lab: Laboratory, candidate: Candidate, target: Slot, now: Date) {
    try {
      return await this.booking.validateWaitlistAllocation(transaction, lab, candidate.userId, {
        activityId: candidate.activityId, timeSlotId: target.id, attendees: candidate.attendees,
      }, { id: candidate.id, originalDay: candidate.requestedDay }, now);
    } catch (error) {
      if (error instanceof BadRequestException || error instanceof ConflictException || error instanceof NotFoundException) {
        return error.message;
      }
      throw error;
    }
  }

  private async convert(transaction: ReservationTransaction, lab: Laboratory, group: QuotedCandidate[]) {
    const now = await this.reservations.clock(transaction);
    const groupId = group.length > 1 ? randomUUID() : null;
    if (group.some(({ candidate, quote }) => quote.summary.startsAt <= now || candidate.requestedStartsAt <= now)) {
      throw new Error("Waitlist allocation passed the beginning of a slot.");
    }
    for (const { candidate, quote } of group) {
      const id = await this.booking.createFromWaitlist(transaction, lab, candidate.userId, quote, now, {
        groupId, legacyReservationId: candidate.legacyReservationId,
      });
      await this.entries.accept(transaction, lab.schema_name, candidate, id, quote.summary.timeSlotId, groupId, now);
    }
  }

  private async lockLaboratory(transaction: ReservationTransaction, id: string, userId: string) {
    await this.reservations.lockStudent(transaction, userId);
    const lab = await this.reservations.laboratory(transaction, id, true);
    if (!lab) throw new NotFoundException("No encontramos el laboratorio.");
    return { ...lab, id };
  }
}
