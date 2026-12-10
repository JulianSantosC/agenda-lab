import type { QueryExecutorProvider } from "kysely";

import type { AttendanceFact } from "../entities/no-show-report.entity";

// Filters of one period. Dates are calendar dates in Colombia time (YYYY-MM-DD), both included.
export type AttendanceFilter = {
  from: string;
  to: string;
  activityId: string | null;
};

// Every method receives the caller's executor, so both periods are read from one consistent snapshot.
export abstract class NoShowRepository {
  // Classifies, by activity, the reservations whose slot ended before `now`: attended, no-show or unregistered.
  abstract findAttendanceFacts(executor: QueryExecutorProvider, schema: string, filter: AttendanceFilter, now: Date): Promise<AttendanceFact[]>;
}