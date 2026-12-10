import { BadRequestException, Injectable } from "@nestjs/common";

import type { InstitutionalActor } from "../../../identity/domain/services/user-identity.service";
import { ReservationRepository } from "../../../reservations/persistence/reservation.repository";
import { followUpStatuses, type FollowUpStatus, type FollowUpUser, type FollowUpUserFilter } from "../entities/compliance-report.entity";
import { requireLaboratoryAdmin } from "../laboratory-access";
import { ComplianceRepository } from "../repositories/compliance.repository";
import { cleanSearch, parsePage } from "../report-page";

export type FollowUpUsersQuery = {
  status?: string;
  user?: string;
  page?: string;
  pageSize?: string;
};

export type FollowUpUsersResponse = {
  filters: FollowUpUserFilter;
  items: FollowUpUser[];
  total: number;
  page: number;
  pageSize: number;
  generatedAt: Date;
};

// HU-44: users with a follow-up note and the state of the note. Same access and logging rules as the late events list.
@Injectable()
export class GetFollowUpUsersUseCase {
  constructor(private readonly reservations: ReservationRepository, private readonly compliance: ComplianceRepository) {}

  execute(actor: InstitutionalActor, laboratoryId: string, query: FollowUpUsersQuery): Promise<FollowUpUsersResponse> {
    return this.reservations.transaction(async (transaction) => {
      const lab = await requireLaboratoryAdmin(this.reservations, transaction, actor, laboratoryId);
      const now = await this.reservations.clock(transaction);

      if (query.status !== undefined && !(followUpStatuses as readonly string[]).includes(query.status)) {
        throw new BadRequestException("Seleccione un estado de nota válido.");
      }
      const filters: FollowUpUserFilter = { status: (query.status as FollowUpStatus | undefined) ?? null, user: cleanSearch(query.user) };
      const { page, pageSize, limit, offset } = parsePage(query.page, query.pageSize);

      const result = await this.compliance.findFollowUpUsers(transaction, lab.schema_name, filters, { limit, offset });
      await this.compliance.auditConsultation(transaction, lab.schema_name, actor.userId, "report.follow_up_users.read",
        { filters, records: result.items.length, total: result.total, page, pageSize }, now);
      return { filters, items: result.items, total: result.total, page, pageSize, generatedAt: now };
    }, "repeatable read");
  }
}