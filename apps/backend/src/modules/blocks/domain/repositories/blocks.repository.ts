import type { QueryExecutorProvider } from "kysely";

import type { AffectedReservation, Block } from "../entities/block.entity";

// Contains the required data to create a block in one laboratory.
export type CreateBlock = {
  schema: string;
  activityId: string | null;
  startsAt: Date;
  endsAt: Date;
  reason: string;
};

// Every method receives the caller's executor so that the block, the cancellations
// and the emails are written, or discarded, in the same transaction.
export abstract class BlocksRepository {
  abstract activityExists(executor: QueryExecutorProvider, schema: string, activityId: string): Promise<boolean>;

  // Lists the active blocks that have not ended yet.
  abstract findActive(executor: QueryExecutorProvider, schema: string, now: Date): Promise<Block[]>;

  // Finds and locks the future reservations that overlap the range, so a concurrent
  // cancellation or rescheduling cannot change them while the block is applied.
  abstract findAffectedReservations(
    executor: QueryExecutorProvider,
    schema: string,
    range: { activityId: string | null; startsAt: Date; endsAt: Date },
    now: Date,
  ): Promise<AffectedReservation[]>;

  abstract create(executor: QueryExecutorProvider, block: CreateBlock): Promise<Block>;

  // Marks the block as cancelled (the row is kept for the audit trail).
  // Returns false when there is no active block with that id.
  abstract remove(executor: QueryExecutorProvider, schema: string, id: string, now: Date): Promise<boolean>;

  abstract audit(
    executor: QueryExecutorProvider,
    schema: string,
    actorId: string,
    action: string,
    blockId: string,
    detail: Record<string, unknown>,
    now: Date,
  ): Promise<void>;
}
