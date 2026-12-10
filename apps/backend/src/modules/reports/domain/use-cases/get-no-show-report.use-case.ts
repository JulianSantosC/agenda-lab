import { BadRequestException, Injectable } from "@nestjs/common";

import type { InstitutionalActor } from "../../../identity/domain/services/user-identity.service";
import { ReservationRepository } from "../../../reservations/persistence/reservation.repository";
import type { NoShowReport } from "../entities/no-show-report.entity";
import { requireLaboratoryAdmin } from "../laboratory-access";
import { compareSummaries, summarizeAttendance } from "../no-show-calculator";
import { NoShowRepository } from "../repositories/no-show.repository";
import { addDays, assertPeriod, colombiaDate, DEFAULT_RANGE_DAYS } from "../report-period";

export type NoShowFilter = {
  from?: string;
  to?: string;
  compareFrom?: string;
  compareTo?: string;
  activityId?: string | null;
};

// Describes the measure so the screen can always show formula, unit, period, source and the three groups.
export type NoShowMeasureDescription = {
  name: string;
  formula: string;
  unit: string;
  source: string;
  groups: { key: "attended" | "noShow" | "unregistered"; name: string; rule: string }[];
  note: string;
};

export type NoShowReportResponse = NoShowReport & { generatedAt: Date; measure: NoShowMeasureDescription };

const measure: NoShowMeasureDescription = {
  name: "Tasa de inasistencia",
  formula: "No asistió ÷ (Asistió + No asistió) × 100",
  unit: "% de reservas",
  source: "Reservas de franjas ya terminadas y su asistencia registrada",
  groups: [
    { key: "attended", name: "Asistió", rule: "Se registró al menos una persona presente." },
    { key: "noShow", name: "No asistió", rule: "El administrador confirmó la inasistencia." },
    { key: "unregistered", name: "Sin registrar", rule: "La franja terminó y no hay asistencia registrada, o hay 0 asistentes sin confirmar la inasistencia." },
  ],
  note: "Cuenta reservas, no personas. «Sin registrar» no entra en la tasa; si en el periodo no hay ningún resultado registrado se muestra «Sin datos», nunca 0. Las franjas que aún no terminan no se cuentan.",
};

// HU-42: no-show rate, optionally compared with a second period.
@Injectable()
export class GetNoShowReportUseCase {
  constructor(private readonly reservations: ReservationRepository, private readonly noShows: NoShowRepository) {}

  execute(actor: InstitutionalActor, laboratoryId: string, filter: NoShowFilter): Promise<NoShowReportResponse> {
    // Repeatable read: both periods are read from the same snapshot.
    return this.reservations.transaction(async (transaction) => {
      const lab = await requireLaboratoryAdmin(this.reservations, transaction, actor, laboratoryId);
      const now = await this.reservations.clock(transaction);

      // Without dates the base period is the last 30 days up to today.
      const to = filter.to ?? colombiaDate(now);
      const from = filter.from ?? addDays(to, -(DEFAULT_RANGE_DAYS - 1));
      assertPeriod(from, to);

      const comparing = filter.compareFrom !== undefined || filter.compareTo !== undefined;
      if (comparing && (!filter.compareFrom || !filter.compareTo)) {
        throw new BadRequestException("Indique las dos fechas del periodo de comparación.");
      }
      if (comparing) assertPeriod(filter.compareFrom!, filter.compareTo!, "de comparación");

      const activityId = filter.activityId ?? null;
      const base = summarizeAttendance(await this.noShows.findAttendanceFacts(transaction, lab.schema_name, { from, to, activityId }, now));
      const other = comparing
        ? summarizeAttendance(await this.noShows.findAttendanceFacts(transaction, lab.schema_name, { from: filter.compareFrom!, to: filter.compareTo!, activityId }, now))
        : null;

      return {
        base: { from, to, ...base },
        comparison: other ? { from: filter.compareFrom!, to: filter.compareTo!, ...other } : null,
        difference: other ? compareSummaries(base, other) : null,
        filters: { activityId },
        generatedAt: now,
        measure,
      };
    }, "repeatable read");
  }
}