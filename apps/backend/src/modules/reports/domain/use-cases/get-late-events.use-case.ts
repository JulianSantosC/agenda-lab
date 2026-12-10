import { BadRequestException, Injectable } from "@nestjs/common";

import type { InstitutionalActor } from "../../../identity/domain/services/user-identity.service";
import { ReservationRepository } from "../../../reservations/persistence/reservation.repository";
import { lateEventTypes, type LateEvent, type LateEventFilter, type LateEventType } from "../entities/compliance-report.entity";
import { requireLaboratoryAdmin } from "../laboratory-access";
import { ComplianceRepository } from "../repositories/compliance.repository";
import { addDays, assertPeriod, colombiaDate, DEFAULT_RANGE_DAYS } from "../report-period";
import { cleanSearch, parsePage } from "../report-page";

export type LateEventsQuery = {
  from?: string;
  to?: string;
  type?: string;
  user?: string;
  ruleVersion?: string;
  page?: string;
  pageSize?: string;
};

export type LateEventsResponse = {
  filters: LateEventFilter;
  items: LateEvent[];
  total: number;
  page: number;
  pageSize: number;
  generatedAt: Date;
};

const MAX_RULE_VERSION = 32_767;

// HU-44: late cancellations and reschedulings. Shows personal data, so only the laboratory administrator reads it
// and every consultation is logged in the same transaction as the read.
@Injectable()
export class GetLateEventsUseCase {
  constructor(private readonly reservations: ReservationRepository, private readonly compliance: ComplianceRepository) {}

  execute(actor: InstitutionalActor, laboratoryId: string, query: LateEventsQuery): Promise<LateEventsResponse> {
    return this.reservations.transaction(async (transaction) => {
      const lab = await requireLaboratoryAdmin(this.reservations, transaction, actor, laboratoryId);
      const now = await this.reservations.clock(transaction);

      // Without dates the list covers the last 30 days up to today.
      const to = query.to ?? colombiaDate(now);
      const from = query.from ?? addDays(to, -(DEFAULT_RANGE_DAYS - 1));
      assertPeriod(from, to);

      if (query.type !== undefined && !(lateEventTypes as readonly string[]).includes(query.type)) {
        throw new BadRequestException("Seleccione un tipo de incumplimiento válido.");
      }
      const ruleVersion = query.ruleVersion === undefined ? null : Number(query.ruleVersion);
      if (ruleVersion !== null && (!Number.isInteger(ruleVersion) || ruleVersion < 1 || ruleVersion > MAX_RULE_VERSION)) {
        throw new BadRequestException("Ingrese una versión de reglas válida.");
      }
      const filters: LateEventFilter = { from, to, type: (query.type as LateEventType | undefined) ?? null, user: cleanSearch(query.user), ruleVersion };
      const { page, pageSize, limit, offset } = parsePage(query.page, query.pageSize);

      const result = await this.compliance.findLateEvents(transaction, lab.schema_name, filters, { limit, offset });
      // The log stores who, when, the filters and how many records, but not the personal data that was shown.
      await this.compliance.auditConsultation(transaction, lab.schema_name, actor.userId, "report.late_events.read",
        { filters, records: result.items.length, total: result.total, page, pageSize }, now);
      return { filters, items: result.items, total: result.total, page, pageSize, generatedAt: now };
    }, "repeatable read");
  }
}
