import type { QueryExecutorProvider } from "kysely";

import type { BlockFact, SlotFact } from "../entities/occupancy-report.entity";

// Filters of the occupancy report. Dates are calendar dates in Colombia time (YYYY-MM-DD), both included.
export type OccupancyFilter = {
  from: string;
  to: string;
  activityId: string | null;
};

// Every method receives the caller's executor, so the report reads from one consistent snapshot.
export abstract class OccupancyRepository {
  // One fact per time slot of the period, with the attendance figures of its confirmed reservations.
  abstract findSlotFacts(executor: QueryExecutorProvider, schema: string, filter: OccupancyFilter): Promise<SlotFact[]>;

  // Blocks that are not cancelled and overlap the range.
  abstract findBlocks(executor: QueryExecutorProvider, schema: string, range: { startsAt: Date; endsAt: Date }): Promise<BlockFact[]>;
}
