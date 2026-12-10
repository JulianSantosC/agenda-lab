"use client";

import { useEffect, useState } from "react";
import { QueryFeedback } from "../../catalog/catalog-parts";
import { formatReservationDate, formatReservationTimeRange, reservationCalendarDate } from "../../catalog/reservation-dates";
import { StudentShell } from "../../catalog/student-shell";
import { useCatalogData } from "../../catalog/use-catalog-data";
import { ReportsTabs } from "../reports-tabs";
import { ExportButton } from "../export-button";

interface Group {
  windows: number;
  windowsWithEvidence: number;
  reservedCapacity: { percent: number | null; attendees: number; capacity: number };
  verifiedCapacity: { percent: number | null; attendees: number | null; capacity: number | null };
  verifiedTime: { percent: number | null; usedHours: number | null; availableHours: number | null };
}

interface Measure {
  key: "verifiedTime" | "reservedCapacity" | "verifiedCapacity";
  name: string;
  formula: string;
  unit: string;
  period: string;
  source: string;
  note: string;
}

interface SlotRow {
  date: string;
  startsAt: string;
  endsAt: string;
  activities: string[];
  status: "upcoming" | "ended";
  reservedAttendees: number;
  reservedPercent: number;
  verifiedAttendees: number | null;
  verifiedPercent: number | null;
  pendingVerification: number;
}

interface Report {
  capacity: number;
  summary: Group;
  byActivity: ({ activityId: string; activityName: string } & Group)[];
  byDay: ({ date: string } & Group)[];
  bySlot: SlotRow[];
  filters: { from: string; to: string; activityId: string | null };
  measures: Measure[];
}

const MAX_RANGE_DAYS = 186;
const NO_DATA = "Sin datos";

const percentText = (value: number | null) => value === null ? NO_DATA : `${value.toLocaleString("es-CO")} %`;
const hoursText = (value: number) => `${value.toLocaleString("es-CO")} h`;
const dayText = (date: string) => formatReservationDate(`${date}T12:00:00-05:00`);

function addDays(date: string, days: number) {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

// What each figure is made of, always shown next to the percentage.
function detail(measure: Measure["key"], group: Group, capacity: number): string {
  if (measure === "reservedCapacity") {
    const { attendees, capacity: offered } = group.reservedCapacity;
    return group.windows === 0 ? "No hay franjas en el periodo."
      : `${attendees} asistentes de ${offered} plazas ofrecidas (${capacity} × ${group.windows} ${group.windows === 1 ? "franja" : "franjas"}).`;
  }
  if (measure === "verifiedCapacity") {
    const { attendees, capacity: offered } = group.verifiedCapacity;
    return attendees === null || offered === null
      ? `Ninguna franja tiene la asistencia completa registrada (0 de ${group.windows}).`
      : `${attendees} asistentes de ${offered} plazas ofrecidas (${capacity} × ${group.windowsWithEvidence} ${group.windowsWithEvidence === 1 ? "franja" : "franjas"} con evidencia).`;
  }
  const { usedHours, availableHours } = group.verifiedTime;
  return usedHours === null || availableHours === null
    ? `Ninguna franja tiene la asistencia completa registrada (0 de ${group.windows}).`
    : `${hoursText(usedHours)} de uso de ${hoursText(availableHours)} disponibles.`;
}

const percentOf = (group: Group, measure: Measure["key"]) => group[measure].percent;

function MeasureCard({ measure, group, capacity }: { measure: Measure; group: Group; capacity: number }) {
  const value = percentOf(group, measure.key);
  return <li className="catalog-card occupancy-measure">
    <h3>{measure.name}</h3>
    <p className="occupancy-value" data-empty={value === null}>{percentText(value)}</p>
    <p>{detail(measure.key, group, capacity)}</p>
    <dl>
      <div><dt>Fórmula</dt><dd>{measure.formula}</dd></div>
      <div><dt>Unidad</dt><dd>{measure.unit}</dd></div>
      <div><dt>Periodo</dt><dd>{measure.period}</dd></div>
      <div><dt>Fuente</dt><dd>{measure.source}</dd></div>
      <div><dt>Nota</dt><dd>{measure.note}</dd></div>
    </dl>
  </li>;
}

function GroupCells({ group }: { group: Group }) {
  const { reservedCapacity, verifiedCapacity, verifiedTime } = group;
  return <>
    <td>{percentText(reservedCapacity.percent)}<small>{reservedCapacity.attendees} de {reservedCapacity.capacity}</small></td>
    <td>{percentText(verifiedCapacity.percent)}
      <small>{verifiedCapacity.attendees === null ? `${group.windowsWithEvidence} de ${group.windows} franjas con evidencia`
        : `${verifiedCapacity.attendees} de ${verifiedCapacity.capacity}`}</small></td>
    <td>{percentText(verifiedTime.percent)}
      <small>{verifiedTime.usedHours === null || verifiedTime.availableHours === null ? `${group.windowsWithEvidence} de ${group.windows} franjas con evidencia`
        : `${hoursText(verifiedTime.usedHours)} de ${hoursText(verifiedTime.availableHours)}`}</small></td>
  </>;
}

function GroupHead({ first }: { first: string }) {
  return <tr>
    <th scope="col">{first}</th>
    <th scope="col">Aforo reservado</th>
    <th scope="col">Aforo verificado</th>
    <th scope="col">Tiempo verificado</th>
  </tr>;
}

function OccupancyReport({ report }: { report: Report }) {
  const { summary, capacity } = report;
  const order = ["verifiedTime", "reservedCapacity", "verifiedCapacity"];
  const measures = [...report.measures].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  return <>
    <p className="occupancy-coverage catalog-muted" role="status">
      {summary.windows === 0 ? "No hay franjas en el periodo seleccionado."
        : `${summary.windowsWithEvidence} de ${summary.windows} ${summary.windows === 1 ? "franja tiene" : "franjas tienen"} la asistencia completa registrada. Las demás figuran como «${NO_DATA}» en las medidas verificadas.`}
    </p>
    <section aria-labelledby="occupancy-summary">
      <h2 id="occupancy-summary">Resumen del periodo</h2>
      <ul className="occupancy-measures">
        {measures.map((measure) => <MeasureCard key={measure.key} measure={measure} group={summary} capacity={capacity} />)}
      </ul>
    </section>

    {summary.windows > 0 && <>
      <section aria-labelledby="occupancy-activities">
        <h2 id="occupancy-activities">Por actividad</h2>
        <div className="occupancy-table-panel" role="region" tabIndex={0} aria-label="Ocupación por actividad">
          <table className="occupancy-table">
            <caption className="occupancy-empty">Las actividades en la misma franja comparten las {capacity} plazas del laboratorio.</caption>
            <thead><GroupHead first="Actividad" /></thead>
            <tbody>{report.byActivity.map((group) => <tr key={group.activityId}>
              <th scope="row">{group.activityName}</th><GroupCells group={group} />
            </tr>)}</tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="occupancy-days">
        <h2 id="occupancy-days">Por día</h2>
        <div className="occupancy-table-panel" role="region" tabIndex={0} aria-label="Ocupación por día">
          <table className="occupancy-table">
            <thead><GroupHead first="Día" /></thead>
            <tbody>{report.byDay.map((group) => <tr key={group.date}>
              <th scope="row">{dayText(group.date)}</th><GroupCells group={group} />
            </tr>)}</tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="occupancy-slots">
        <h2 id="occupancy-slots">Por franja</h2>
        <div className="occupancy-table-panel" role="region" tabIndex={0} aria-label="Ocupación por franja">
          <table className="occupancy-table">
            <thead><tr>
              <th scope="col">Franja</th>
              <th scope="col">Actividades</th>
              <th scope="col">Aforo reservado</th>
              <th scope="col">Aforo verificado</th>
            </tr></thead>
            <tbody>{report.bySlot.map((slot) => <tr key={`${slot.startsAt}/${slot.endsAt}`}>
              <th scope="row">{dayText(slot.date)}<small>{formatReservationTimeRange(slot.startsAt, slot.endsAt)}</small></th>
              <td>{slot.activities.join(", ")}</td>
              <td>{percentText(slot.reservedPercent)}<small>{slot.reservedAttendees} de {capacity}{slot.status === "upcoming" ? " · aún no ocurre" : ""}</small></td>
              <td>{percentText(slot.verifiedPercent)}
                <small>{slot.verifiedAttendees !== null ? `${slot.verifiedAttendees} de ${capacity}`
                  : slot.status === "upcoming" ? "Aún no ocurre"
                    : `Falta registrar asistencia en ${slot.pendingVerification} ${slot.pendingVerification === 1 ? "reserva" : "reservas"}`}</small></td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>
    </>}
  </>;
}

export default function OccupancyPage() {
  const labs = useCatalogData<{ id: string; name: string }[]>("me/review-laboratories");
  const [selectedLab, setSelectedLab] = useState("");
  const [activityId, setActivityId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const lab = selectedLab || labs.data?.[0]?.id;
  const labName = labs.data?.find(({ id }) => id === lab)?.name;

  // Default period: the last 30 days up to today, in Colombia time.
  useEffect(() => {
    const today = reservationCalendarDate(new Date().toISOString());
    setTo(today);
    setFrom(addDays(today, -29));
  }, []);

  const rangeError = !from || !to ? "" : from > to ? "La fecha inicial no puede ser posterior a la final."
    : (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000 >= MAX_RANGE_DAYS ? `El periodo no puede superar ${MAX_RANGE_DAYS} días.` : "";
  const ready = Boolean(lab && from && to && !rangeError);

  const activities = useCatalogData<{ activities: { id: string; name: string; active: boolean }[] }>(lab ? `laboratories/${lab}/activities` : null);
  const report = useCatalogData<Report>(ready
    ? `laboratories/${lab}/reports/occupancy?${new URLSearchParams({ from, to, ...(activityId ? { activityId } : {}) })}` : null);

  return <StudentShell admin laboratoryName={labName}>
    <section aria-labelledby="occupancy-heading">
      <h1 id="occupancy-heading" tabIndex={-1}>Ocupación del laboratorio</h1>
      <p className="catalog-muted">Compare lo reservado con lo que realmente ocurrió. Las tres medidas se calculan por separado y nunca se mezclan.</p>
      <ReportsTabs current="/reports/occupancy" />
      {!labs.data && <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback>}
      {labs.data?.length === 0 && <p className="catalog-card">Su cuenta no tiene un laboratorio asignado.</p>}
      {lab && <>
        <div className="occupancy-filters">
          {labs.data && labs.data.length > 1 && <div className="agenda-field">
            <label htmlFor="occupancy-lab">Laboratorio</label>
            <select id="occupancy-lab" value={lab} onChange={(event) => { setSelectedLab(event.target.value); setActivityId(""); }}>
              {labs.data.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
            </select>
          </div>}
          <div className="agenda-field">
            <label htmlFor="occupancy-activity">Actividad</label>
            <select id="occupancy-activity" value={activityId} disabled={!activities.data} onChange={(event) => setActivityId(event.target.value)}>
              <option value="">Todas las actividades</option>
              {activities.data?.activities.map(({ id, name, active }) => <option value={id} key={id}>{active ? name : `${name} (inactiva)`}</option>)}
            </select>
          </div>
          <div className="agenda-field">
            <label htmlFor="occupancy-from">Desde</label>
            <input id="occupancy-from" type="date" value={from} max={to || undefined} aria-invalid={Boolean(rangeError)}
              aria-describedby={rangeError ? "occupancy-range-error" : undefined} onChange={(event) => setFrom(event.target.value)} />
          </div>
          <div className="agenda-field">
            <label htmlFor="occupancy-to">Hasta</label>
            <input id="occupancy-to" type="date" value={to} min={from || undefined} aria-invalid={Boolean(rangeError)}
              onChange={(event) => setTo(event.target.value)} />
          </div>
        </div>
        {activities.error && <QueryFeedback error={activities.error} retry={activities.retry}>Consultando las actividades…</QueryFeedback>}
        {rangeError && <p id="occupancy-range-error" className="reservation-error" role="alert">{rangeError}</p>}
        {ready && <ExportButton laboratoryId={lab} kind="occupancy" params={{ from, to, activityId }} />}
        {ready && !report.data && <QueryFeedback error={report.error} retry={report.retry}>Calculando la ocupación…</QueryFeedback>}
        {ready && report.data && <OccupancyReport report={report.data} />}
      </>}
    </section>
  </StudentShell>;
}
