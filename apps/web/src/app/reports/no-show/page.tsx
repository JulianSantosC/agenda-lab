"use client";

import { useEffect, useState } from "react";
import { QueryFeedback } from "../../catalog/catalog-parts";
import { StudentShell } from "../../catalog/student-shell";
import { useCatalogData } from "../../catalog/use-catalog-data";
import { ReportsTabs } from "../reports-tabs";
import { ExportButton } from "../export-button";

interface Figures {
  attended: number;
  noShow: number;
  unregistered: number;
  recorded: number;
  noShowRate: number | null;
}

interface Period extends Figures {
  from: string;
  to: string;
  byActivity: ({ activityId: string; activityName: string } & Figures)[];
}

interface Report {
  base: Period;
  comparison: Period | null;
  difference: { rateDifference: number | null; direction: "up" | "down" | "same" | null } | null;
  measure: {
    name: string;
    formula: string;
    unit: string;
    source: string;
    groups: { key: string; name: string; rule: string }[];
    note: string;
  };
}

const MAX_RANGE_DAYS = 186;
const DAY_MS = 86_400_000;
const NO_DATA = "Sin datos";
const calendarToday = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" });
const shortDate = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" });

const percentText = (value: number | null) => value === null ? NO_DATA : `${value.toLocaleString("es-CO")} %`;
const dateText = (date: string) => shortDate.format(new Date(`${date}T00:00:00Z`));
const periodText = ({ from, to }: { from: string; to: string }) => `${dateText(from)} – ${dateText(to)}`;
const addDays = (date: string, days: number) => new Date(new Date(`${date}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / DAY_MS;

function rangeProblem(from: string, to: string, label = "") {
  if (!from || !to) return "";
  const suffix = label ? ` ${label}` : "";
  if (from > to) return `La fecha inicial del periodo${suffix} no puede ser posterior a la final.`;
  return daysBetween(from, to) >= MAX_RANGE_DAYS ? `El periodo${suffix} no puede superar ${MAX_RANGE_DAYS} días.` : "";
}

function PeriodCard({ title, period }: { title: string; period: Period }) {
  return <li className="catalog-card noshow-period">
    <h3>{title}</h3>
    <p className="catalog-muted">{periodText(period)}</p>
    <p className="noshow-rate" data-empty={period.noShowRate === null}>{percentText(period.noShowRate)}</p>
    <p>{period.noShowRate === null
      ? `Ninguna reserva tiene la asistencia registrada${period.unregistered ? ` (${period.unregistered} sin registrar)` : ""}.`
      : `${period.noShow} ${period.noShow === 1 ? "inasistencia" : "inasistencias"} de ${period.recorded} ${period.recorded === 1 ? "reserva" : "reservas"} con resultado registrado.`}</p>
    <dl className="noshow-counts">
      <div><dt>Asistió</dt><dd>{period.attended}</dd></div>
      <div><dt>No asistió</dt><dd>{period.noShow}</dd></div>
      <div><dt>Sin registrar</dt><dd>{period.unregistered}</dd></div>
    </dl>
  </li>;
}

function ActivityTable({ caption, period }: { caption: string; period: Period }) {
  return <div className="noshow-table-panel" role="region" tabIndex={0} aria-label="Inasistencia por actividad">
    <table className="noshow-table">
      <caption>{caption}</caption>
      <thead><tr>
        <th scope="col">Actividad</th>
        <th scope="col">Asistió</th>
        <th scope="col">No asistió</th>
        <th scope="col">Sin registrar</th>
        <th scope="col">Tasa de inasistencia</th>
      </tr></thead>
      <tbody>{period.byActivity.map((row) => <tr key={row.activityId}>
        <th scope="row">{row.activityName}</th>
        <td>{row.attended}</td>
        <td>{row.noShow}</td>
        <td>{row.unregistered}</td>
        <td>{percentText(row.noShowRate)}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

function differenceText({ rateDifference, direction }: NonNullable<Report["difference"]>) {
  if (rateDifference === null || direction === null) {
    return `No se puede comparar: uno de los periodos no tiene reservas con resultado registrado («${NO_DATA}»).`;
  }
  const points = Math.abs(rateDifference).toLocaleString("es-CO");
  if (direction === "same") return "La tasa de inasistencia es igual en los dos periodos.";
  return `En el periodo de comparación la tasa ${direction === "up" ? "subió" : "bajó"} ${points} puntos porcentuales frente al periodo base.`;
}

function NoShowReport({ report }: { report: Report }) {
  const { base, comparison, difference, measure } = report;
  const hasActivities = base.byActivity.length > 0 || (comparison?.byActivity.length ?? 0) > 0;
  return <>
    <section aria-labelledby="noshow-summary">
      <h2 id="noshow-summary">{comparison ? "Comparación de periodos" : "Resumen del periodo"}</h2>
      <ul className="noshow-periods" data-single={!comparison}>
        <PeriodCard title={comparison ? "Periodo base" : measure.name} period={base} />
        {comparison && <PeriodCard title="Periodo de comparación" period={comparison} />}
      </ul>
      {difference && <p className="noshow-difference" role="status">{differenceText(difference)}</p>}
    </section>

    {hasActivities ? <section aria-labelledby="noshow-activities">
      <h2 id="noshow-activities">Por actividad</h2>
      {base.byActivity.length > 0 ? <ActivityTable caption={`Periodo base: ${periodText(base)}`} period={base} />
        : <p className="catalog-muted">El periodo base no tiene reservas de franjas terminadas.</p>}
      {comparison && (comparison.byActivity.length > 0
        ? <ActivityTable caption={`Periodo de comparación: ${periodText(comparison)}`} period={comparison} />
        : <p className="catalog-muted">El periodo de comparación no tiene reservas de franjas terminadas.</p>)}
    </section> : <p className="catalog-card" role="status">No hay reservas de franjas terminadas en {comparison ? "ninguno de los periodos" : "el periodo seleccionado"}.</p>}

    <section aria-labelledby="noshow-method" className="catalog-card noshow-method">
      <h2 id="noshow-method">Cómo se calcula</h2>
      <dl>
        <div><dt>Fórmula</dt><dd>{measure.formula}</dd></div>
        <div><dt>Unidad</dt><dd>{measure.unit}</dd></div>
        <div><dt>Periodo</dt><dd>{periodText(base)}{comparison ? ` y ${periodText(comparison)}` : ""}</dd></div>
        <div><dt>Fuente</dt><dd>{measure.source}</dd></div>
        <div><dt>Grupos</dt><dd><ul>{measure.groups.map(({ key, name, rule }) => <li key={key}><strong>{name}:</strong> {rule}</li>)}</ul></dd></div>
        <div><dt>Nota</dt><dd>{measure.note}</dd></div>
      </dl>
    </section>
  </>;
}

export default function NoShowPage() {
  const labs = useCatalogData<{ id: string; name: string }[]>("me/review-laboratories");
  const [selectedLab, setSelectedLab] = useState("");
  const [activityId, setActivityId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [comparing, setComparing] = useState(false);
  const [compareFrom, setCompareFrom] = useState("");
  const [compareTo, setCompareTo] = useState("");
  const lab = selectedLab || labs.data?.[0]?.id;
  const labName = labs.data?.find(({ id }) => id === lab)?.name;

  // Default period: the last 30 days up to today, in Colombia time.
  useEffect(() => {
    const today = calendarToday.format(new Date());
    setTo(today);
    setFrom(addDays(today, -29));
  }, []);

  // Turning the comparison on proposes the period right before the base one, with the same length.
  function toggleComparison(enabled: boolean) {
    setComparing(enabled);
    if (enabled && from && to && !compareFrom && !compareTo) {
      const length = daysBetween(from, to) + 1;
      setCompareTo(addDays(from, -1));
      setCompareFrom(addDays(from, -length));
    }
  }

  const baseProblem = rangeProblem(from, to);
  const compareProblem = comparing ? (!compareFrom || !compareTo ? "Indique las dos fechas del periodo de comparación." : rangeProblem(compareFrom, compareTo, "de comparación")) : "";
  const ready = Boolean(lab && from && to && !baseProblem && !compareProblem);

  const activities = useCatalogData<{ activities: { id: string; name: string; active: boolean }[] }>(lab ? `laboratories/${lab}/activities` : null);
  const parameters = new URLSearchParams({ from, to, ...(activityId ? { activityId } : {}), ...(comparing ? { compareFrom, compareTo } : {}) });
  const report = useCatalogData<Report>(ready ? `laboratories/${lab}/reports/no-show?${parameters}` : null);

  return <StudentShell admin laboratoryName={labName}>
    <section aria-labelledby="noshow-heading">
      <h1 id="noshow-heading" tabIndex={-1}>Inasistencia a las reservas</h1>
      <p className="catalog-muted">Qué parte de las reservas terminó en inasistencia. Las reservas sin registrar se cuentan aparte y no entran en la tasa.</p>
      <ReportsTabs current="/reports/no-show" />
      {!labs.data && <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback>}
      {labs.data?.length === 0 && <p className="catalog-card">Su cuenta no tiene un laboratorio asignado.</p>}
      {lab && <>
        <div className="noshow-filters">
          {labs.data && labs.data.length > 1 && <div className="agenda-field">
            <label htmlFor="noshow-lab">Laboratorio</label>
            <select id="noshow-lab" value={lab} onChange={(event) => { setSelectedLab(event.target.value); setActivityId(""); }}>
              {labs.data.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
            </select>
          </div>}
          <div className="agenda-field">
            <label htmlFor="noshow-activity">Actividad</label>
            <select id="noshow-activity" value={activityId} disabled={!activities.data} onChange={(event) => setActivityId(event.target.value)}>
              <option value="">Todas las actividades</option>
              {activities.data?.activities.map(({ id, name, active }) => <option value={id} key={id}>{active ? name : `${name} (inactiva)`}</option>)}
            </select>
          </div>
          <div className="agenda-field">
            <label htmlFor="noshow-from">Desde</label>
            <input id="noshow-from" type="date" value={from} max={to || undefined} aria-invalid={Boolean(baseProblem)}
              aria-describedby={baseProblem ? "noshow-base-error" : undefined} onChange={(event) => setFrom(event.target.value)} />
          </div>
          <div className="agenda-field">
            <label htmlFor="noshow-to">Hasta</label>
            <input id="noshow-to" type="date" value={to} min={from || undefined} aria-invalid={Boolean(baseProblem)}
              onChange={(event) => setTo(event.target.value)} />
          </div>
        </div>
        <div className="noshow-compare">
          <label className="noshow-compare-toggle" htmlFor="noshow-compare">
            <input id="noshow-compare" type="checkbox" checked={comparing} onChange={(event) => toggleComparison(event.target.checked)} />
            Comparar con otro periodo
          </label>
          {comparing && <div className="noshow-compare-dates">
            <div className="agenda-field">
              <label htmlFor="noshow-compare-from">Comparación desde</label>
              <input id="noshow-compare-from" type="date" value={compareFrom} max={compareTo || undefined} aria-invalid={Boolean(compareProblem)}
                aria-describedby={compareProblem ? "noshow-compare-error" : undefined} onChange={(event) => setCompareFrom(event.target.value)} />
            </div>
            <div className="agenda-field">
              <label htmlFor="noshow-compare-to">Comparación hasta</label>
              <input id="noshow-compare-to" type="date" value={compareTo} min={compareFrom || undefined} aria-invalid={Boolean(compareProblem)}
                onChange={(event) => setCompareTo(event.target.value)} />
            </div>
          </div>}
        </div>
        {activities.error && <QueryFeedback error={activities.error} retry={activities.retry}>Consultando las actividades…</QueryFeedback>}
        {baseProblem && <p id="noshow-base-error" className="reservation-error" role="alert">{baseProblem}</p>}
        {compareProblem && <p id="noshow-compare-error" className="reservation-error" role="alert">{compareProblem}</p>}
        {ready && <ExportButton laboratoryId={lab} kind="no-show" params={{ from, to, activityId, ...(comparing ? { compareFrom, compareTo } : {}) }} />}
        {ready && !report.data && <QueryFeedback error={report.error} retry={report.retry}>Calculando la inasistencia…</QueryFeedback>}
        {ready && report.data && <NoShowReport report={report.data} />}
      </>}
    </section>
  </StudentShell>;
}
