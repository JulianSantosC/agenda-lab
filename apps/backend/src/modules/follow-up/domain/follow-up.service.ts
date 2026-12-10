import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { isLaboratoryAdmin, type InstitutionalActor } from "../../identity/domain/services/user-identity.service";
import { FollowUpRepository } from "../persistence/follow-up.repository";

@Injectable()
export class FollowUpService {
  constructor(private readonly notes: FollowUpRepository) {}

  own(actor: InstitutionalActor) {
    return this.notes.transaction(async (transaction) => {
      const notes = [];
      const now = new Date();
      for (const lab of await this.notes.laboratories(transaction)) {
        const note = await this.notes.read(transaction, lab.schema, actor.userId);
        await this.notes.audit(transaction, lab.schema, actor.userId, note?.id ?? null, "follow_up.read", now, { scope: "own" });
        if (note) notes.push({ ...note, laboratoryId: lab.id, laboratoryName: lab.name });
      }
      return notes;
    });
  }

  managed(actor: InstitutionalActor, laboratoryId: string, userId: string, noteId?: string) {
    if (!isLaboratoryAdmin(actor.role)) throw new ForbiddenException("Su rol no permite consultar este seguimiento.");
    return this.notes.transaction(async (transaction) => {
      const [lab] = await this.notes.laboratories(transaction, laboratoryId);
      if (!lab || !lab.administratorIds.includes(actor.userId)) throw new NotFoundException("No encontramos un laboratorio a su cargo.");
      const note = await this.notes.read(transaction, lab.schema, userId, noteId);
      if (noteId && !note) throw new NotFoundException("No encontramos la nota de seguimiento.");
      await this.notes.audit(transaction, lab.schema, actor.userId, note?.id ?? null, "follow_up.read", new Date(),
        { scope: "laboratory", userId });
      return { note: note && { ...note, laboratoryId, laboratoryName: lab.name } };
    });
  }
}
