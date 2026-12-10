import { BadRequestException, Injectable } from "@nestjs/common";

import type { InstitutionalActor } from "../../../identity/domain/services/user-identity.service";
import { ReservationRepository } from "../../../reservations/persistence/reservation.repository";
import type { OccupancyReport } from "../entities/occupancy-report.entity";
import { requireLaboratoryAdmin } from "../laboratory-access";
import { buildOccupancyReport } from "../occupancy-calculator";
import { OccupancyRepository } from "../repositories/occupancy.repository";

const COLOMBIA_OFFSET_MS = 5 * 3_600_000;
const DAY_MS = 86_400_000;
const MAX_RANGE_DAYS = 186;
const DEFAULT_RANGE_DAYS = 30;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

// Describes each measure so the screen can always show formula, unit, period and source.
export type MeasureDescription = {
  key: "verifiedTime" | "reservedCapacity" | "verifiedCapacity";
  name: string;
  formula: string;
  unit: string;
  period: string;
  source: string;
  note: string;
};

export type OccupancyReportResponse = OccupancyReport & {
  filters: { from: string; to: string; activityId: string | null };
  generatedAt: Date;
  measures: MeasureDescription[];
};

// Calendar date (YYYY-MM-DD) in Colombia time, which has no daylight saving.
const colombiaDate = (instant: Date) => new Date(instant.getTime() - COLOMBIA_OFFSET_MS).toISOString().slice(0, 10);
const startOfDay = (date: string) => new Date(`${date}T00:00:00-05:00`);
const addDays = (date: string, days: number) => new Date(new Date(`${date}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);

function assertDate(value: string) {
  // An impossible date such as 2026-13-40 gives an invalid Date, whose toISOString() would throw, so it is checked first.
  const date = new Date(`${value}T00:00:00Z`);
  const valid = datePattern.test(value) && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  if (!valid) throw new BadRequestException("Ingrese fechas válidas.");
}

function describeMeasures(period: string): MeasureDescription[] {
  return [
    {
      key: "verifiedTime",
      name: "Ocupación temporal verificada",
      formula: "Horas de uso verificadas ÷ horas disponibles × 100",
      unit: "% de horas",
      period,
      source: "Franjas con asistencia registrada y bloqueos del laboratorio",
      note: "Aproximación: se toma la duración completa de cada franja con asistentes registrados como tiempo de uso. Las franjas que se solapan no se cuentan dos veces y el tiempo bloqueado no cuenta como disponible.",
    },
    {
      key: "reservedCapacity",
      name: "Ocupación del aforo reservada",
      formula: "Asistentes con reserva confirmada ÷ (capacidad × franjas) × 100",
      unit: "% del aforo",
      period,
      source: "Reservas confirmadas (personas registradas) y capacidad del laboratorio",
      note: "Es una previsión: incluye franjas que aún no ocurren y no prueba que los asistentes se presentaran.",
    },
    {
      key: "verifiedCapacity",
      name: "Ocupación del aforo verificada",
      formula: "Asistentes registrados ÷ (capacidad × franjas con evidencia) × 100",
      unit: "% del aforo",
      period,
      source: "Asistencia registrada en las reservas de franjas ya terminadas",
      note: "Solo cuenta franjas terminadas cuyas reservas confirmadas tienen la asistencia registrada. Sin ese registro se muestra «Sin datos», nunca 0.",
    },
  ];
}

// HU-41: occupancy dashboard by slot, day and activity.
@Injectable()
export class GetOccupancyReportUseCase {
  constructor(private readonly reservations: ReservationRepository, private readonly occupancy: OccupancyRepository) {}

  execute(actor: InstitutionalActor, laboratoryId: string, filter: { from?: string; to?: string; activityId?: string | null }): Promise<OccupancyReportResponse> {
    // Repeatable read: slots and blocks are read from the same snapshot.
    return this.reservations.transaction(async (transaction) => {
      const lab = await requireLaboratoryAdmin(this.reservations, transaction, actor, laboratoryId);
      const now = await this.reservations.clock(transaction);

      // Without dates the report covers the last 30 days up to today.
      const to = filter.to ?? colombiaDate(now);
      const from = filter.from ?? addDays(to, -(DEFAULT_RANGE_DAYS - 1));
      assertDate(from);
      assertDate(to);
      if (from > to) throw new BadRequestException("La fecha inicial no puede ser posterior a la final.");
      if ((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS >= MAX_RANGE_DAYS) {
        throw new BadRequestException(`El periodo no puede superar ${MAX_RANGE_DAYS} días.`);
      }
      const activityId = filter.activityId ?? null;

      const facts = await this.occupancy.findSlotFacts(transaction, lab.schema_name, { from, to, activityId });
      const blocks = await this.occupancy.findBlocks(transaction, lab.schema_name, { startsAt: startOfDay(from), endsAt: startOfDay(addDays(to, 1)) });

      const report = buildOccupancyReport({ capacity: lab.max_capacity, facts, blocks, now });
      return {
        ...report,
        filters: { from, to, activityId },
        generatedAt: now,
        measures: describeMeasures(`${from} a ${to}`),
      };
    }, "repeatable read");
  }
}