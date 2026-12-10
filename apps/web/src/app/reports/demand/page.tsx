"use client";

import { useEffect, useState } from "react";
import { QueryFeedback } from "../../catalog/catalog-parts";
import { StudentShell } from "../../catalog/student-shell";
import { useCatalogData } from "../../catalog/use-catalog-data";
import { ReportsTabs } from "../reports-tabs";
import { ExportButton } from "../export-button";

interface RankedActivity {
  position: number;
  activityId: string;
  activityName: string;
  active: boolean;
  reservations: number;
  confirmed: number;
  pendingApproval: number;
  notApproved: number;
  share: number | null;
}

interface Peak { hours: number[]; reservations: number }

interface Report {
  period: { from: string; to: string };
  totals: { reservations: number; confirmed: number; pendingApproval: number; notApproved: number };
  ranking: RankedActivity[];
  heatMap: { weekdays: number[]; hours: number[]; cells: { weekday: number; hour: number; reservations: number }[]; max: number };
  peaks: { byWeekday: ({ weekday: number } & Peak)[]; byDay: ({ date: string } & Peak)[] };
  unmet: {
    noCapacity: number;
    minimumNotReached: number;
    byActivity: { activityId: string; activityName: string; noCapacity: number; minimumNotReached: number }[];
  };
  measure: {
    name: string;
    source: string;
    reservationGroups: { key: string; name: string; rule: string }[];
    excluded: string;
    heatMap: string;
    peakHour: string;
    unmet: { key: string; name: string; rule: string }[];
    note: string;
  };
}

const MAX_RANGE_DAYS = 186;
const DAY_MS = 86_400_000;
const NO_DATA = "Sin datos";
const weekdayNames = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const calendarToday = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" });
const shortDate = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "UTC" });

const dateText = (date: string) => shortDate.format(new Date(`${date}T00:00:00Z`));
const periodText = ({ from, to }: { from: string; to: string }) => `${dateText(from)} – ${dateText(to)}`;
const hourText = (hour: number) => `${hour}:00`;
const hoursText = (hours: number[]) => hours.map(hourText).join(" y ");
const addDays = (date: string, days: number) => new Date(new Date(`${date}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / DAY_MS;
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function rangeProblem(from: string, to: string) {
  if (!from || !to) return "";
  if (from > to) return "La fecha inicial del periodo no puede ser posterior a la final.";
  return daysBetween(from, to) >= MAX_RANGE_DAYS ? `El periodo no puede superar ${MAX_RANGE_DAYS} días.` : "";
}

function Ranking({ report }: { report: Report }) {
  const top = Math.max(...report.ranking.map((row) => row.reservations), 0);
  return <section className="demand-section" aria-labelledby="demand-ranking">
    <h2 id="demand-ranking">Actividades más solicitadas</h2>
    <p className="catalog-muted">Reservas de franjas del periodo, de la más a la menos solicitada. Las actividades sin reservas quedan al final.</p>
    <div className="demand-table-panel" role="region" tabIndex={0} aria-label="Actividades más solicitadas">
      <table className="demand-table">
        <caption>{plural(report.totals.reservations, "reserva", "reservas")} entre {periodText(report.period)}</caption>
        <thead><tr>
          <th scope="col">Puesto</th>
          <th scope="col">Actividad</th>
          <th scope="col" className="demand-number">Reservas</th>
          <th scope="col">Participación</th>
          <th scope="col" className="demand-number">Confirmadas</th>
          <th scope="col" className="demand-number">En espera de aprobación</th>
          <th scope="col" className="demand-number">Sin aprobar</th>
        </tr></thead>
        <tbody>{report.ranking.map((row) => <tr key={row.activityId}>
          <td>{row.reservations === 0 ? "—" : row.position}</td>
          <th scope="row">{row.active ? row.activityName : `${row.activityName} (inactiva)`}{row.reservations === 0 && <span className="demand-low"> · Sin reservas</span>}</th>
          <td className="demand-number">{row.reservations}</td>
          <td>
            <span className="demand-bar" aria-hidden="true"><span style={{ width: `${top === 0 ? 0 : (row.reservations / top) * 100}%` }} /></span>
            <span className="demand-low">{row.share === null ? NO_DATA : `${row.share.toLocaleString("es-CO")} %`}</span>
          </td>
          <td className="demand-number">{row.confirmed}</td>
          <td className="demand-number">{row.pendingApproval}</td>
          <td className="demand-number">{row.notApproved}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}

function HeatMap({ report }: { report: Report }) {
  const { heatMap, peaks } = report;
  if (heatMap.cells.length === 0) {
    return <section className="demand-section" aria-labelledby="demand-heat">
      <h2 id="demand-heat">Horas pico</h2>
      <p className="catalog-card" role="status">{NO_DATA}: no hay reservas confirmadas en el periodo.</p>
    </section>;
  }
  // Monday to Friday are always shown; Saturday and Sunday only when they have reservations.
  const weekdays = [1, 2, 3, 4, 5, 6, 7].filter((day) => day <= 5 || heatMap.weekdays.includes(day));
  const count = (weekday: number, hour: number) => heatMap.cells.find((cell) => cell.weekday === weekday && cell.hour === hour)?.reservations ?? 0;
  return <section className="demand-section" aria-labelledby="demand-heat">
    <h2 id="demand-heat">Horas pico</h2>
    <p className="catalog-muted">Reservas confirmadas por día de la semana y hora de inicio de la franja, sumadas en el periodo. Más oscuro significa más reservas.</p>
    <div className="demand-table-panel" role="region" tabIndex={0} aria-label="Mapa de demanda por día y hora">
      <table className="demand-table demand-heat">
        <caption>Reservas confirmadas por día y hora</caption>
        <thead><tr>
          <th scope="col"><span className="demand-hidden">Día</span></th>
          {heatMap.hours.map((hour) => <th scope="col" key={hour}>{hourText(hour)}</th>)}
        </tr></thead>
        <tbody>{weekdays.map((weekday) => <tr key={weekday}>
          <th scope="row">{weekdayNames[weekday]}</th>
          {heatMap.hours.map((hour) => {
            const value = count(weekday, hour);
            const level = heatMap.max === 0 ? 0 : value / heatMap.max;
            return <td key={hour} style={{ "--level": level } as never} data-strong={level >= 0.6} data-empty={value === 0}
              aria-label={`${weekdayNames[weekday]} ${hourText(hour)}: ${plural(value, "reserva", "reservas")}`}>{value === 0 ? "·" : value}</td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>
    <h3>Hora pico de cada día de la semana</h3>
    <ul className="demand-peaks">
      {peaks.byWeekday.map((peak) => <li key={peak.weekday}>
        <strong>{weekdayNames[peak.weekday]}:</strong> {hoursText(peak.hours)} ({plural(peak.reservations, "reserva", "reservas")}{peak.hours.length > 1 ? " cada una" : ""})
      </li>)}
    </ul>
  </section>;
}

function Unmet({ report }: { report: Report }) {
  const { unmet, measure } = report;
  const [noCapacity, minimum] = measure.unmet;
  return <section className="demand-section" aria-labelledby="demand-unmet">
    <h2 id="demand-unmet">Demanda en lista de espera</h2>
    <p className="catalog-muted">Solicitudes que aún no se atendieron. Las dos causas son distintas y no se suman.</p>
    <ul className="demand-unmet">
      <li className="catalog-card demand-cause">
        <h3>{noCapacity.name}</h3>
        <strong>{unmet.noCapacity}</strong>
        <p className="catalog-muted">{noCapacity.rule}</p>
      </li>
      <li className="catalog-card demand-cause">
        <h3>{minimum.name}</h3>
        <strong>{unmet.minimumNotReached}</strong>
        <p className="catalog-muted">{minimum.rule}</p>
      </li>
    </ul>
    {unmet.byActivity.length > 0 && <div className="demand-table-panel" role="region" tabIndex={0} aria-label="Demanda en lista de espera por actividad">
      <table className="demand-table">
        <caption>Por actividad</caption>
        <thead><tr>
          <th scope="col">Actividad</th>
          <th scope="col" className="demand-number">{noCapacity.name}</th>
          <th scope="col" className="demand-number">{minimum.name}</th>
        </tr></thead>
        <tbody>{unmet.byActivity.map((row) => <tr key={row.activityId}>
          <th scope="row">{row.activityName}</th>
          <td className="demand-number">{row.noCapacity}</td>
          <td className="demand-number">{row.minimumNotReached}</td>
        </tr>)}</tbody>
      </table>
    </div>}
    {unmet.byActivity.length === 0 && <p className="catalog-card" role="status">No hay solicitudes sin atender en el periodo.</p>}
  </section>;
}

function DemandReport({ report }: { report: Report }) {
  const { totals, measure } = report;
  return <>
    <section className="demand-section" aria-labelledby="demand-summary">
      <h2 id="demand-summary">Resumen del periodo</h2>
      <ul className="demand-totals">
        <li><strong>{totals.reservations}</strong><span>Reservas</span></li>
        <li><strong>{totals.confirmed}</strong><span>Confirmadas</span></li>
        <li><strong>{totals.pendingApproval}</strong><span>En espera de aprobación</span></li>
        <li><strong>{totals.notApproved}</strong><span>Sin aprobar</span></li>
      </ul>
    </section>
    {report.ranking.length === 0 ? <p className="catalog-card" role="status">No hay actividades para mostrar con ese filtro.</p> : <Ranking report={report} />}
    <HeatMap report={report} />
    <Unmet report={report} />
    <section aria-labelledby="demand-method" className="catalog-card demand-method">
      <h2 id="demand-method">Cómo se calcula</h2>
      <dl>
        <div><dt>Periodo</dt><dd>{periodText(report.period)}</dd></div>
        <div><dt>Fuente</dt><dd>{measure.source}</dd></div>
        <div><dt>Grupos de reservas</dt><dd><ul>{measure.reservationGroups.map(({ key, name, rule }) => <li key={key}><strong>{name}:</strong> {rule}</li>)}</ul></dd></div>
        <div><dt>No se cuentan</dt><dd>{measure.excluded}</dd></div>
        <div><dt>Mapa de calor</dt><dd>{measure.heatMap}</dd></div>
        <div><dt>Hora pico</dt><dd>{measure.peakHour}</dd></div>
        <div><dt>Nota</dt><dd>{measure.note}</dd></div>
      </dl>
    </section>
  </>;
}

export default function DemandPage() {
  const labs = useCatalogData<{ id: string; name: string }[]>("me/review-laboratories");
  const [selectedLab, setSelectedLab] = useState("");
  const [activityId, setActivityId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const lab = selectedLab || labs.data?.[0]?.id;
  const labName = labs.data?.find(({ id }) => id === lab)?.name;

  // Default period: the last 30 days up to today, in Colombia time.
  useEffect(() => {
    const today = calendarToday.format(new Date());
    setTo(today);
    setFrom(addDays(today, -29));
  }, []);

  const problem = rangeProblem(from, to);
  const ready = Boolean(lab && from && to && !problem);
  const activities = useCatalogData<{ activities: { id: string; name: string; active: boolean }[] }>(lab ? `laboratories/${lab}/activities` : null);
  const parameters = new URLSearchParams({ from, to, ...(activityId ? { activityId } : {}) });
  const report = useCatalogData<Report>(ready ? `laboratories/${lab}/reports/demand?${parameters}` : null);

  return <StudentShell admin laboratoryName={labName}>
    <section aria-labelledby="demand-heading">
      <h1 id="demand-heading" tabIndex={-1}>Demanda y horas pico</h1>
      <p className="catalog-muted">Qué actividades se reservan más, a qué horas se concentra la demanda y cuántas solicitudes quedaron sin atender.</p>
      <ReportsTabs current="/reports/demand" />
      {!labs.data && <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback>}
      {labs.data?.length === 0 && <p className="catalog-card">Su cuenta no tiene un laboratorio asignado.</p>}
      {lab && <>
        <div className="demand-filters">
          {labs.data && labs.data.length > 1 && <div className="agenda-field">
            <label htmlFor="demand-lab">Laboratorio</label>
            <select id="demand-lab" value={lab} onChange={(event) => { setSelectedLab(event.target.value); setActivityId(""); }}>
              {labs.data.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
            </select>
          </div>}
          <div className="agenda-field">
            <label htmlFor="demand-activity">Actividad</label>
            <select id="demand-activity" value={activityId} disabled={!activities.data} onChange={(event) => setActivityId(event.target.value)}>
              <option value="">Todas las actividades</option>
              {activities.data?.activities.map(({ id, name, active }) => <option value={id} key={id}>{active ? name : `${name} (inactiva)`}</option>)}
            </select>
          </div>
          <div className="agenda-field">
            <label htmlFor="demand-from">Desde</label>
            <input id="demand-from" type="date" value={from} max={to || undefined} aria-invalid={Boolean(problem)}
              aria-describedby={problem ? "demand-error" : undefined} onChange={(event) => setFrom(event.target.value)} />
          </div>
          <div className="agenda-field">
            <label htmlFor="demand-to">Hasta</label>
            <input id="demand-to" type="date" value={to} min={from || undefined} aria-invalid={Boolean(problem)} onChange={(event) => setTo(event.target.value)} />
          </div>
        </div>
        {activities.error && <QueryFeedback error={activities.error} retry={activities.retry}>Consultando las actividades…</QueryFeedback>}
        {problem && <p id="demand-error" className="reservation-error" role="alert">{problem}</p>}
        {ready && <ExportButton laboratoryId={lab} kind="demand" params={{ from, to, activityId }} />}
        {ready && !report.data && <QueryFeedback error={report.error} retry={report.retry}>Calculando la demanda…</QueryFeedback>}
        {ready && report.data && <DemandReport report={report.data} />}
      </>}
    </section>
  </StudentShell>;
}
