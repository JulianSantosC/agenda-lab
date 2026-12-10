"use client";

import { useEffect, useState } from "react";
import { QueryFeedback } from "../../catalog/catalog-parts";
import { StudentShell } from "../../catalog/student-shell";
import { useCatalogData } from "../../catalog/use-catalog-data";
import { ExportButton } from "../export-button";
import { ReportsTabs } from "../reports-tabs";

interface Documentation {
  maxRows: number;
  format: Record<"encoding" | "separator" | "decimals" | "dates" | "missing" | "safety", string>;
  exports: {
    kind: string;
    title: string;
    description: string;
    personalData: boolean;
    filters: { label: string; parameter: string; description: string }[];
    columns: { header: string; description: string }[];
  }[];
}

const MAX_RANGE_DAYS = 186;
const DAY_MS = 86_400_000;
const calendarToday = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" });
const statuses = [
  ["confirmed", "Confirmada"], ["in_progress", "En curso"], ["completed", "Completada"], ["no_show", "Inasistencia"],
  ["pending_approval", "En espera de aprobación"], ["pending_training_approval", "En espera de aprobación de capacitación"],
  ["pending_spot_availability", "En espera de cupo"], ["cancelled_by_user", "Cancelada por el usuario"],
  ["cancelled_by_lab", "Cancelada por el laboratorio"], ["rejected", "Rechazada"], ["expired", "Vencida"],
] as const;

const addDays = (date: string, days: number) => new Date(new Date(`${date}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / DAY_MS;

function rangeProblem(from: string, to: string) {
  if (!from || !to) return "";
  if (from > to) return "La fecha inicial del periodo no puede ser posterior a la final.";
  return daysBetween(from, to) >= MAX_RANGE_DAYS ? `El periodo no puede superar ${MAX_RANGE_DAYS} días.` : "";
}

function Documentation({ documentation }: { documentation: Documentation }) {
  const { format } = documentation;
  return <section className="export-section" aria-labelledby="export-docs-heading">
    <h2 id="export-docs-heading">Qué contiene cada archivo</h2>
    <p className="catalog-muted">Todos los archivos son CSV y se pueden abrir con Excel. Cada reporte también se exporta desde su propia pantalla, con los filtros que tenga aplicados.</p>
    <div className="catalog-card">
      <h3>Formato de los archivos</h3>
      <ul className="export-format">
        <li><strong>Codificación:</strong> {format.encoding}</li>
        <li><strong>Separador:</strong> {format.separator}</li>
        <li><strong>Decimales:</strong> {format.decimals}</li>
        <li><strong>Fechas y horas:</strong> {format.dates}</li>
        <li><strong>Sin datos:</strong> {format.missing}</li>
        <li><strong>Seguridad:</strong> {format.safety}</li>
        <li><strong>Tamaño:</strong> hasta {documentation.maxRows.toLocaleString("es-CO")} filas por archivo.</li>
      </ul>
    </div>
    <div className="export-docs">
      {documentation.exports.map((item, index) => <details className="export-doc" key={item.kind} open={index === 0}>
        <summary>{item.title}{item.personalData && <span className="export-badge">Incluye datos personales</span>}</summary>
        <div className="export-doc-body">
          <p>{item.description}{item.personalData && " La exportación queda registrada: quién, cuándo, con qué filtros y cuántas filas."}</p>
          <div>
            <h3>Filtros</h3>
            <ul>{item.filters.map((filter) => <li key={filter.parameter}><strong>{filter.label}:</strong> {filter.description}</li>)}</ul>
          </div>
          <div className="export-table-panel" role="region" tabIndex={0} aria-label="Columnas del archivo">
            <table className="export-table">
              <caption className="export-hidden">Columnas de {item.title}</caption>
              <thead><tr><th scope="col">Columna</th><th scope="col">Descripción</th></tr></thead>
              <tbody>{item.columns.map((column) => <tr key={column.header}><th scope="row">{column.header}</th><td>{column.description}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
      </details>)}
    </div>
  </section>;
}

export default function ExportPage() {
  const labs = useCatalogData<{ id: string; name: string }[]>("me/review-laboratories");
  const [selectedLab, setSelectedLab] = useState("");
  const [activityId, setActivityId] = useState("");
  const [status, setStatus] = useState("");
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
  const activities = useCatalogData<{ activities: { id: string; name: string; active: boolean }[] }>(lab ? `laboratories/${lab}/activities` : null);
  const documentation = useCatalogData<Documentation>(lab ? `laboratories/${lab}/reports/exports` : null);

  return <StudentShell admin laboratoryName={labName}>
    <section aria-labelledby="export-heading">
      <h1 id="export-heading" tabIndex={-1}>Exportar datos</h1>
      <p className="catalog-muted">Descargue las reservas del laboratorio para analizarlas con sus herramientas.</p>
      <ReportsTabs current="/reports/export" />
      {!labs.data && <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback>}
      {labs.data?.length === 0 && <p className="catalog-card">Su cuenta no tiene un laboratorio asignado.</p>}
      {lab && <>
        <section className="export-section" aria-labelledby="export-reservations">
          <h2 id="export-reservations">Reservas</h2>
          <p className="catalog-card" role="note">
            El archivo incluye el nombre y el correo institucional de quien hizo cada reserva. Cada exportación queda registrada: quién la hizo, cuándo, con qué filtros y cuántas filas.
          </p>
          <div className="export-filters">
            {labs.data && labs.data.length > 1 && <div className="agenda-field">
              <label htmlFor="export-lab">Laboratorio</label>
              <select id="export-lab" value={lab} onChange={(event) => { setSelectedLab(event.target.value); setActivityId(""); }}>
                {labs.data.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
              </select>
            </div>}
            <div className="agenda-field">
              <label htmlFor="export-activity">Actividad</label>
              <select id="export-activity" value={activityId} disabled={!activities.data} onChange={(event) => setActivityId(event.target.value)}>
                <option value="">Todas las actividades</option>
                {activities.data?.activities.map(({ id, name, active }) => <option value={id} key={id}>{active ? name : `${name} (inactiva)`}</option>)}
              </select>
            </div>
            <div className="agenda-field">
              <label htmlFor="export-status">Estado de la reserva</label>
              <select id="export-status" value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">Todos los estados</option>
                {statuses.map(([value, name]) => <option value={value} key={value}>{name}</option>)}
              </select>
            </div>
            <div className="agenda-field">
              <label htmlFor="export-from">Desde</label>
              <input id="export-from" type="date" value={from} max={to || undefined} aria-invalid={Boolean(problem)}
                aria-describedby={problem ? "export-error" : undefined} onChange={(event) => setFrom(event.target.value)} />
            </div>
            <div className="agenda-field">
              <label htmlFor="export-to">Hasta</label>
              <input id="export-to" type="date" value={to} min={from || undefined} aria-invalid={Boolean(problem)} onChange={(event) => setTo(event.target.value)} />
            </div>
          </div>
          {activities.error && <QueryFeedback error={activities.error} retry={activities.retry}>Consultando las actividades…</QueryFeedback>}
          {problem && <p id="export-error" className="reservation-error" role="alert">{problem}</p>}
          {from && to && !problem && <ExportButton laboratoryId={lab} kind="reservations" label="Exportar reservas (CSV)" params={{ from, to, activityId, status }} />}
        </section>
        {!documentation.data && <QueryFeedback error={documentation.error} retry={documentation.retry}>Consultando la documentación de los archivos…</QueryFeedback>}
        {documentation.data && <Documentation documentation={documentation.data} />}
      </>}
    </section>
  </StudentShell>;
}
