import type { QueryExecutorProvider } from "kysely";

import type {
  FollowUpUser, FollowUpUserFilter, LateEvent, LateEventFilter, Page, PageResult,
} from "../entities/compliance-report.entity";

// Every method receives the caller's executor, so the list, its total and the audit entry share one transaction.
export abstract class ComplianceRepository {
  // Late cancellations and reschedulings, most recent first.
  abstract findLateEvents(executor: QueryExecutorProvider, schema: string, filter: LateEventFilter, page: Page): Promise<PageResult<LateEvent>>;

  // Follow-up notes with their user, active ones first and then the most recent.
  abstract findFollowUpUsers(executor: QueryExecutorProvider, schema: string, filter: FollowUpUserFilter, page: Page): Promise<PageResult<FollowUpUser>>;

  // Logs a consultation of personal data: who, when, with which filters and how many records.
  abstract auditConsultation(
    executor: QueryExecutorProvider,
    schema: string,
    actorId: string,
    action: string,
    detail: Record<string, unknown>,
    now: Date,
  ): Promise<void>;
}