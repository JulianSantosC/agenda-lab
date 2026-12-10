import type { QueryExecutorProvider } from "kysely";

import type { DemandFact, HourFact, UnmetFact } from "../entities/demand-report.entity";

// Filters of the period. Dates are calendar dates in Colombia time (YYYY-MM-DD), both included.
export type DemandFilter = {
  from: string;
  to: string;
  activityId: string | null;
};

// Every method receives the caller's executor, so the three reads come from one consistent snapshot.
export abstract class DemandRepository {
  // Reservations by activity and approval state for slots in the period. Active activities without reservations are included with 0.
  abstract findDemand(executor: QueryExecutorProvider, schema: string, filter: DemandFilter): Promise<DemandFact[]>;
  // Confirmed reservations by day and starting hour of their slot.
  abstract findHours(executor: QueryExecutorProvider, schema: string, filter: DemandFilter): Promise<HourFact[]>;
  // Waitlist requests not served (not accepted, not cancelled) by activity and cause.
  abstract findUnmet(executor: QueryExecutorProvider, schema: string, filter: DemandFilter): Promise<UnmetFact[]>;
}