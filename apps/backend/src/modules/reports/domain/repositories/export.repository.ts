import type { QueryExecutorProvider } from "kysely";

import type { ExportFilter, ReservationExportRow } from "../entities/export.entity";

export abstract class ExportRepository {
  // Reservations of the slots in the period with the person who booked them, oldest slot first.
  // At most `limit` rows are returned, so the caller can ask for one more than it accepts and detect an oversized export.
  abstract findReservations(executor: QueryExecutorProvider, schema: string, filter: ExportFilter, limit: number): Promise<ReservationExportRow[]>;
}