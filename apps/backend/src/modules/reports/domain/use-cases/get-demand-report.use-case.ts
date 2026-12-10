import { Injectable } from "@nestjs/common";

import type { InstitutionalActor } from "../../../identity/domain/services/user-identity.service";
import { ReservationRepository } from "../../../reservations/persistence/reservation.repository";
import { buildHeatMap, findPeaks, rankActivities, summarizeUnmet } from "../demand-calculator";
import type { DemandReport } from "../entities/demand-report.entity";
import { requireLaboratoryAdmin } from "../laboratory-access";
import { DemandRepository } from "../repositories/demand.repository";
import { addDays, assertPeriod, colombiaDate, DEFAULT_RANGE_DAYS } from "../report-period";

export type DemandFilterInput = {
  from?: string;
  to?: string;
  activityId?: string | null;
};

// Describes what is counted so the screen can always show the definitions next to the figures.
export type DemandMeasureDescription = {
  name: string;
  source: string;
  reservationGroups: { key: "confirmed" | "pendingApproval" | "notApproved"; name: string; rule: string }[];
  excluded: string;
  heatMap: string;
  peakHour: string;
  unmet: { key: "noCapacity" | "minimumNotReached"; name: string; rule: string }[];
  note: string;
};

export type DemandReportResponse = DemandReport & { generatedAt: Date; measure: DemandMeasureDescription };

const measure: DemandMeasureDescription = {
  name: "Demanda por actividad",
  source: "Reservas por la fecha de su franja y solicitudes de la lista de espera",
  reservationGroups: [
    { key: "confirmed", name: "Confirmadas", rule: "Reservas confirmadas, en curso, completadas o con inasistencia." },
    { key: "pendingApproval", name: "En espera de aprobación", rule: "Reservas que aún necesitan aprobación." },
    { key: "notApproved", name: "Sin aprobar", rule: "Reservas rechazadas o cuya aprobación venció." },
  ],
  excluded: "No se cuentan las reservas canceladas ni las que esperan cupo, porque estas últimas hacen parte de la lista de espera.",
  heatMap: "Reservas confirmadas por día de la semana y hora de inicio de la franja, sumadas en el periodo.",
  peakHour: "La hora pico de un día es la hora con más reservas confirmadas; si varias horas empatan, se muestran todas.",
  unmet: [
    { key: "noCapacity", name: "Por falta de cupo", rule: "Solicitudes en espera porque la franja no tenía cupo." },
    { key: "minimumNotReached", name: "Mínimo no alcanzado", rule: "Solicitudes en espera porque el grupo no alcanzó el mínimo de participantes." },
  ],
  note: "Las dos causas de la lista de espera se muestran por separado y no se suman. No incluyen las solicitudes ya aceptadas ni las canceladas.",
};

// HU-43: demand by activity, heat map by day and hour, peak hours and unserved waitlist demand.
@Injectable()
export class GetDemandReportUseCase {
  constructor(private readonly reservations: ReservationRepository, private readonly demand: DemandRepository) {}

  execute(actor: InstitutionalActor, laboratoryId: string, filter: DemandFilterInput): Promise<DemandReportResponse> {
    // Repeatable read: the three reads come from the same snapshot, so their figures agree with each other.
    return this.reservations.transaction(async (transaction) => {
      const lab = await requireLaboratoryAdmin(this.reservations, transaction, actor, laboratoryId);
      const now = await this.reservations.clock(transaction);

      // Without dates the period is the last 30 days up to today.
      const to = filter.to ?? colombiaDate(now);
      const from = filter.from ?? addDays(to, -(DEFAULT_RANGE_DAYS - 1));
      assertPeriod(from, to);

      const activityId = filter.activityId ?? null;
      const criteria = { from, to, activityId };
      const { ranking, totals } = rankActivities(await this.demand.findDemand(transaction, lab.schema_name, criteria));
      const hours = await this.demand.findHours(transaction, lab.schema_name, criteria);
      const unmet = summarizeUnmet(await this.demand.findUnmet(transaction, lab.schema_name, criteria));

      return {
        period: { from, to },
        filters: { activityId },
        totals,
        ranking,
        heatMap: buildHeatMap(hours),
        peaks: findPeaks(hours),
        unmet,
        generatedAt: now,
        measure,
      };
    }, "repeatable read");
  }
}