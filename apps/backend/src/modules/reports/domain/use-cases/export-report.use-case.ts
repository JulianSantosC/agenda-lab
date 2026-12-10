import { BadRequestException, Injectable } from "@nestjs/common";

import type { InstitutionalActor } from "../../../identity/domain/services/user-identity.service";
import { ReservationRepository } from "../../../reservations/persistence/reservation.repository";
import { toCsv } from "../csv";
import { lateEventTypes, type LateEventFilter, type LateEventType, followUpStatuses, type FollowUpStatus, type FollowUpUserFilter } from "../entities/compliance-report.entity";
import { reservationStatuses, type ExportFile, type ExportFilter, type ExportKind, type ExportTable, type ReservationStatus } from "../entities/export.entity";
import { definitionOf, exportCatalog, exportFormat } from "../export-catalog";
import { demandRows, followUpRows, lateEventRows, noShowRows, occupancyRows, reservationRows } from "../export-rows";
import { requireLaboratoryAdmin } from "../laboratory-access";
import { ComplianceRepository } from "../repositories/compliance.repository";
import { ExportRepository } from "../repositories/export.repository";
import { cleanSearch } from "../report-page";
import { addDays, assertPeriod, colombiaDate, DEFAULT_RANGE_DAYS } from "../report-period";
import { GetDemandReportUseCase } from "./get-demand-report.use-case";
import { GetNoShowReportUseCase } from "./get-no-show-report.use-case";
import { GetOccupancyReportUseCase } from "./get-occupancy-report.use-case";

// Every parameter any export accepts; each export reads only its own and ignores the rest.
export type ExportQuery = {
  from?: string;
  to?: string;
  activityId?: string;
  status?: string;
  compareFrom?: string;
  compareTo?: string;
  type?: string;
  user?: string;
  ruleVersion?: string;
};

// A file bigger than this is refused: it would be slow to build and no longer useful in a spreadsheet.
export const MAX_EXPORT_ROWS = 20_000;
const MAX_RULE_VERSION = 32_767;

// HU-45: exports of the reservations and of the reports to CSV. The administrator of the laboratory is the only one allowed,
// the export respects the same filters and validation as the screen, and every export is logged (who, when, filters, rows).
@Injectable()
export class ExportReportUseCase {
  constructor(
    private readonly reservations: ReservationRepository,
    private readonly compliance: ComplianceRepository,
    private readonly exports: ExportRepository,
    private readonly occupancy: GetOccupancyReportUseCase,
    private readonly noShow: GetNoShowReportUseCase,
    private readonly demand: GetDemandReportUseCase,
  ) {}

  execute(actor: InstitutionalActor, laboratoryId: string, kind: ExportKind, query: ExportQuery): Promise<ExportFile> {
    if (kind === "reservations") return this.reservationsExport(actor, laboratoryId, query);
    if (kind === "late-events") return this.lateEventsExport(actor, laboratoryId, query);
    if (kind === "follow-up-users") return this.followUpExport(actor, laboratoryId, query);
    if (kind === "occupancy") return this.occupancyExport(actor, laboratoryId, query);
    if (kind === "no-show") return this.noShowExport(actor, laboratoryId, query);
    return this.demandExport(actor, laboratoryId, query);
  }

  // Documentation of every export (filters and columns) and of the file format. Only the administrator of the laboratory sees it.
  describe(actor: InstitutionalActor, laboratoryId: string) {
    return this.reservations.transaction(async (transaction) => {
      await requireLaboratoryAdmin(this.reservations, transaction, actor, laboratoryId);
      return { exports: exportCatalog, format: exportFormat, maxRows: MAX_EXPORT_ROWS };
    });
  }

  // --- exports with personal data: read and log in one transaction, so nothing is delivered without its log entry ---

  private reservationsExport(actor: InstitutionalActor, laboratoryId: string, query: ExportQuery) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await requireLaboratoryAdmin(this.reservations, transaction, actor, laboratoryId);
      const now = await this.reservations.clock(transaction);
      const { from, to } = this.period(query, now);
      if (query.status !== undefined && !(reservationStatuses as readonly string[]).includes(query.status)) {
        throw new BadRequestException("Seleccione un estado de reserva válido.");
      }
      const filter: ExportFilter = { from, to, activityId: query.activityId ?? null, status: (query.status as ReservationStatus | undefined) ?? null };
      const items = await this.exports.findReservations(transaction, lab.schema_name, filter, MAX_EXPORT_ROWS + 1);
      this.assertSize(items.length);
      const table = reservationRows(items);
      await this.audit(transaction, lab.schema_name, actor, now, "reservations", { ...filter }, table.rows.length);
      return this.file("reservations", table, `${from}_${to}`);
    }, "repeatable read");
  }

  private lateEventsExport(actor: InstitutionalActor, laboratoryId: string, query: ExportQuery) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await requireLaboratoryAdmin(this.reservations, transaction, actor, laboratoryId);
      const now = await this.reservations.clock(transaction);
      const { from, to } = this.period(query, now);
      if (query.type !== undefined && !(lateEventTypes as readonly string[]).includes(query.type)) {
        throw new BadRequestException("Seleccione un tipo de incumplimiento válido.");
      }
      const ruleVersion = query.ruleVersion === undefined ? null : Number(query.ruleVersion);
      if (ruleVersion !== null && (!Number.isInteger(ruleVersion) || ruleVersion < 1 || ruleVersion > MAX_RULE_VERSION)) {
        throw new BadRequestException("Ingrese una versión de reglas válida.");
      }
      const filter: LateEventFilter = { from, to, type: (query.type as LateEventType | undefined) ?? null, user: cleanSearch(query.user), ruleVersion };
      const { items } = await this.compliance.findLateEvents(transaction, lab.schema_name, filter, { limit: MAX_EXPORT_ROWS + 1, offset: 0 });
      this.assertSize(items.length);
      const table = lateEventRows(items);
      await this.audit(transaction, lab.schema_name, actor, now, "late-events", { ...filter }, table.rows.length);
      return this.file("late-events", table, `${from}_${to}`);
    }, "repeatable read");
  }

  private followUpExport(actor: InstitutionalActor, laboratoryId: string, query: ExportQuery) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await requireLaboratoryAdmin(this.reservations, transaction, actor, laboratoryId);
      const now = await this.reservations.clock(transaction);
      if (query.status !== undefined && !(followUpStatuses as readonly string[]).includes(query.status)) {
        throw new BadRequestException("Seleccione un estado de nota válido.");
      }
      const filter: FollowUpUserFilter = { status: (query.status as FollowUpStatus | undefined) ?? null, user: cleanSearch(query.user) };
      const { items } = await this.compliance.findFollowUpUsers(transaction, lab.schema_name, filter, { limit: MAX_EXPORT_ROWS + 1, offset: 0 });
      this.assertSize(items.length);
      const table = followUpRows(items);
      await this.audit(transaction, lab.schema_name, actor, now, "follow-up-users", { ...filter }, table.rows.length);
      return this.file("follow-up-users", table, colombiaDate(now));
    }, "repeatable read");
  }

  // --- exports of aggregated reports: they reuse the report itself, so the file always matches the screen ---

  private async occupancyExport(actor: InstitutionalActor, laboratoryId: string, query: ExportQuery) {
    const report = await this.occupancy.execute(actor, laboratoryId, { from: query.from, to: query.to, activityId: query.activityId });
    const table = occupancyRows(report);
    this.assertSize(table.rows.length);
    await this.log(actor, laboratoryId, "occupancy", { ...report.filters }, table.rows.length);
    return this.file("occupancy", table, `${report.filters.from}_${report.filters.to}`);
  }

  private async noShowExport(actor: InstitutionalActor, laboratoryId: string, query: ExportQuery) {
    const report = await this.noShow.execute(actor, laboratoryId, {
      from: query.from, to: query.to, compareFrom: query.compareFrom, compareTo: query.compareTo, activityId: query.activityId,
    });
    const table = noShowRows(report);
    this.assertSize(table.rows.length);
    const filters = {
      from: report.base.from, to: report.base.to, compareFrom: report.comparison?.from ?? null, compareTo: report.comparison?.to ?? null,
      activityId: report.filters.activityId,
    };
    await this.log(actor, laboratoryId, "no-show", filters, table.rows.length);
    return this.file("no-show", table, `${report.base.from}_${report.base.to}`);
  }

  private async demandExport(actor: InstitutionalActor, laboratoryId: string, query: ExportQuery) {
    const report = await this.demand.execute(actor, laboratoryId, { from: query.from, to: query.to, activityId: query.activityId });
    const table = demandRows(report);
    this.assertSize(table.rows.length);
    await this.log(actor, laboratoryId, "demand", { ...report.period, activityId: report.filters.activityId }, table.rows.length);
    return this.file("demand", table, `${report.period.from}_${report.period.to}`);
  }

  // --- helpers ---

  // Without dates the export covers the last 30 days up to today.
  private period(query: ExportQuery, now: Date) {
    const to = query.to ?? colombiaDate(now);
    const from = query.from ?? addDays(to, -(DEFAULT_RANGE_DAYS - 1));
    assertPeriod(from, to);
    return { from, to };
  }

  private assertSize(rows: number) {
    if (rows > MAX_EXPORT_ROWS) {
      throw new BadRequestException(`La exportación supera ${MAX_EXPORT_ROWS.toLocaleString("es-CO")} filas. Acote el periodo o aplique más filtros.`);
    }
  }

  private file(kind: ExportKind, table: ExportTable, suffix: string): ExportFile {
    return { filename: `${definitionOf(kind).filename}_${suffix}.csv`, content: toCsv(table.headers, table.rows), rows: table.rows.length };
  }

  // The log keeps who exported, when, what, with which filters and how many rows, but never the exported data.
  private audit(transaction: Parameters<ComplianceRepository["auditConsultation"]>[0], schema: string, actor: InstitutionalActor, now: Date,
    kind: ExportKind, filters: Record<string, unknown>, rows: number) {
    return this.compliance.auditConsultation(transaction, schema, actor.userId, "report.export",
      { kind, format: "csv", personalData: definitionOf(kind).personalData, filters, rows }, now);
  }

  // Aggregated reports were already read by their own use case, so the log entry goes in its own transaction.
  private log(actor: InstitutionalActor, laboratoryId: string, kind: ExportKind, filters: Record<string, unknown>, rows: number) {
    return this.reservations.transaction(async (transaction) => {
      const lab = await requireLaboratoryAdmin(this.reservations, transaction, actor, laboratoryId);
      await this.audit(transaction, lab.schema_name, actor, await this.reservations.clock(transaction), kind, filters, rows);
    });
  }
}