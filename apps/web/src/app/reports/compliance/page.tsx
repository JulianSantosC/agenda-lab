"use client";

import { useEffect, useState, type FormEvent } from "react";
import { QueryFeedback } from "../../catalog/catalog-parts";
import { StudentShell } from "../../catalog/student-shell";
import { useCatalogData } from "../../catalog/use-catalog-data";
import { ReportsTabs } from "../reports-tabs";
import { ExportButton } from "../export-button";

interface LateEvent {
  id: string;
  type: "late_cancellation" | "late_reschedule";
  occurredAt: string;
  reservationId: string;
  reservationReference: string;
  activityName: string;
  userId: string;
  userName: string;
  userEmail: string;
  ruleVersion: number | null;
}

interface FollowUpUser {
  noteId: string;
  userId: string;
  userName: string;
  userEmail: string;
  createdAt: string;
  remainingReviews: number;
  status: "active" | "exhausted";
  origins: { lateCancellation: number; lateReschedule: number; noShow: number };
}

interface PagedReport<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

const PAGE_SIZE = 25;
const MAX_RANGE_DAYS = 186;
const DAY_MS = 86_400_000;
const calendarToday = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" });
const dateTime = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });
const dateOnly = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "America/Bogota" });
const typeNames = { late_cancellation: "Cancelación tardía", late_reschedule: "Reprogramación tardía" } as const;
const statusNames = { active: "Activa", exhausted: "Agotada" } as const;

const addDays = (date: string, days: number) => new Date(new Date(`${date}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / DAY_MS;

function periodProblem(from: string, to: string) {
  if (!from || !to) return "Indique las dos fechas del periodo.";
  if (from > to) return "La fecha inicial del periodo no puede ser posterior a la final.";
  return daysBetween(from, to) >= MAX_RANGE_DAYS ? `El periodo no puede superar ${MAX_RANGE_DAYS} días.` : "";
}

function ruleVersionProblem(value: string) {
  if (!value) return "";
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 32_767 ? "" : "Ingrese una versión de reglas válida.";
}

function Person({ name, email }: { name: string; email: string }) {
  return <div className="compliance-person"><strong>{name}</strong><span>{email}</span></div>;
}

function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return <nav className="compliance-pager" aria-label="Paginación">
    <button type="button" className="catalog-button secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>Anterior</button>
    <p>Página {page} de {pages} · {total} {total === 1 ? "registro" : "registros"}</p>
    <button type="button" className="catalog-button secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>Siguiente</button>
  </nav>;
}

interface LateFilters { from: string; to: string; type: string; user: string; ruleVersion: string }

// Filters are applied only when the form is submitted: every consultation is logged, so typing must not fire requests.
function LateEventsSection({ lab, today }: { lab: string; today: string }) {
  const initial: LateFilters = { from: addDays(today, -29), to: today, type: "", user: "", ruleVersion: "" };
  const [draft, setDraft] = useState(initial);
  const [applied, setApplied] = useState(initial);
  const [page, setPage] = useState(1);
  const problem = periodProblem(draft.from, draft.to) || ruleVersionProblem(draft.ruleVersion);

  const parameters = new URLSearchParams({ from: applied.from, to: applied.to, page: String(page), pageSize: String(PAGE_SIZE) });
  if (applied.type) parameters.set("type", applied.type);
  if (applied.user.trim()) parameters.set("user", applied.user.trim());
  if (applied.ruleVersion) parameters.set("ruleVersion", applied.ruleVersion);
  const report = useCatalogData<PagedReport<LateEvent>>(`laboratories/${lab}/reports/late-events?${parameters}`);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (problem) return;
    setApplied(draft);
    setPage(1);
  }

  const set = (key: keyof LateFilters) => (event: { target: { value: string } }) => setDraft((previous) => ({ ...previous, [key]: event.target.value }));
  return <section className="compliance-section" aria-labelledby="late-heading">
    <h2 id="late-heading">Cancelaciones y reprogramaciones tardías</h2>
    <p className="catalog-muted">Más recientes primero. Las inasistencias confirmadas se ven en el conteo de cada usuario con nota.</p>
    <form className="compliance-filters" onSubmit={submit} noValidate>
      <div className="agenda-field">
        <label htmlFor="late-from">Desde</label>
        <input id="late-from" type="date" value={draft.from} max={draft.to || undefined} onChange={set("from")} />
      </div>
      <div className="agenda-field">
        <label htmlFor="late-to">Hasta</label>
        <input id="late-to" type="date" value={draft.to} min={draft.from || undefined} onChange={set("to")} />
      </div>
      <div className="agenda-field">
        <label htmlFor="late-type">Tipo</label>
        <select id="late-type" value={draft.type} onChange={set("type")}>
          <option value="">Todos los tipos</option>
          <option value="late_cancellation">{typeNames.late_cancellation}</option>
          <option value="late_reschedule">{typeNames.late_reschedule}</option>
        </select>
      </div>
      <div className="agenda-field">
        <label htmlFor="late-user">Usuario (nombre o correo)</label>
        <input id="late-user" type="search" maxLength={100} value={draft.user} onChange={set("user")} />
      </div>
      <div className="agenda-field">
        <label htmlFor="late-rule">Versión de reglas</label>
        <input id="late-rule" type="number" min={1} max={32767} step={1} inputMode="numeric" value={draft.ruleVersion} onChange={set("ruleVersion")} />
      </div>
      <button type="submit" className="catalog-button" disabled={Boolean(problem)}>Consultar</button>
    </form>
    {problem && <p className="reservation-error" role="alert">{problem}</p>}
    <ExportButton laboratoryId={lab} kind="late-events" params={{ from: applied.from, to: applied.to, type: applied.type, user: applied.user.trim(), ruleVersion: applied.ruleVersion }} />
    {!report.data && <QueryFeedback error={report.error} retry={report.retry}>Consultando los incumplimientos…</QueryFeedback>}
    {report.data && (report.data.items.length === 0
      ? <p className="catalog-card" role="status">No hay cancelaciones ni reprogramaciones tardías con esos filtros.</p>
      : <>
        <div className="compliance-table-panel" role="region" tabIndex={0} aria-label="Incumplimientos por reserva">
          <table className="compliance-table">
            <caption>{report.data.total} {report.data.total === 1 ? "evento" : "eventos"} en el periodo</caption>
            <thead><tr>
              <th scope="col">Fecha</th>
              <th scope="col">Tipo</th>
              <th scope="col">Usuario</th>
              <th scope="col">Reserva</th>
              <th scope="col">Actividad</th>
              <th scope="col">Versión de reglas</th>
            </tr></thead>
            <tbody>{report.data.items.map((item) => <tr key={item.id}>
              <td>{dateTime.format(new Date(item.occurredAt))}</td>
              <td>{typeNames[item.type]}</td>
              <th scope="row"><Person name={item.userName} email={item.userEmail} /></th>
              <td>{item.reservationReference}</td>
              <td>{item.activityName}</td>
              <td>{item.ruleVersion ?? "Sin dato"}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <Pager page={report.data.page} pageSize={report.data.pageSize} total={report.data.total} onPage={setPage} />
      </>)}
  </section>;
}

interface UserFilters { status: string; user: string }

function FollowUpSection({ lab }: { lab: string }) {
  const [draft, setDraft] = useState<UserFilters>({ status: "", user: "" });
  const [applied, setApplied] = useState<UserFilters>({ status: "", user: "" });
  const [page, setPage] = useState(1);

  const parameters = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (applied.status) parameters.set("status", applied.status);
  if (applied.user.trim()) parameters.set("user", applied.user.trim());
  const report = useCatalogData<PagedReport<FollowUpUser>>(`laboratories/${lab}/reports/follow-up-users?${parameters}`);

  function submit(event: FormEvent) {
    event.preventDefault();
    setApplied(draft);
    setPage(1);
  }

  return <section className="compliance-section" aria-labelledby="follow-heading">
    <h2 id="follow-heading">Usuarios con nota de seguimiento</h2>
    <p className="catalog-muted">Una nota está activa mientras al usuario le queden revisiones y agotada cuando ya las usó todas.</p>
    <form className="compliance-filters" data-compact="true" onSubmit={submit}>
      <div className="agenda-field">
        <label htmlFor="follow-status">Estado de la nota</label>
        <select id="follow-status" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
          <option value="">Todas</option>
          <option value="active">{statusNames.active}</option>
          <option value="exhausted">{statusNames.exhausted}</option>
        </select>
      </div>
      <div className="agenda-field">
        <label htmlFor="follow-user">Usuario (nombre o correo)</label>
        <input id="follow-user" type="search" maxLength={100} value={draft.user} onChange={(event) => setDraft({ ...draft, user: event.target.value })} />
      </div>
      <button type="submit" className="catalog-button">Consultar</button>
    </form>
    <ExportButton laboratoryId={lab} kind="follow-up-users" params={{ status: applied.status, user: applied.user.trim() }} />
    {!report.data && <QueryFeedback error={report.error} retry={report.retry}>Consultando los usuarios con nota…</QueryFeedback>}
    {report.data && (report.data.items.length === 0
      ? <p className="catalog-card" role="status">No hay usuarios con nota de seguimiento con esos filtros.</p>
      : <>
        <div className="compliance-table-panel" role="region" tabIndex={0} aria-label="Usuarios con nota de seguimiento">
          <table className="compliance-table">
            <caption>{report.data.total} {report.data.total === 1 ? "usuario" : "usuarios"} con nota</caption>
            <thead><tr>
              <th scope="col">Usuario</th>
              <th scope="col">Estado</th>
              <th scope="col">Revisiones restantes</th>
              <th scope="col">Nota creada</th>
              <th scope="col">Origen de la nota</th>
            </tr></thead>
            <tbody>{report.data.items.map((item) => <tr key={item.noteId}>
              <th scope="row"><Person name={item.userName} email={item.userEmail} /></th>
              <td><span className="compliance-badge" data-state={item.status}>{statusNames[item.status]}</span></td>
              <td>{item.remainingReviews}</td>
              <td>{dateOnly.format(new Date(item.createdAt))}</td>
              <td>{item.origins.lateCancellation} {item.origins.lateCancellation === 1 ? "cancelación tardía" : "cancelaciones tardías"} · {item.origins.lateReschedule} {item.origins.lateReschedule === 1 ? "reprogramación tardía" : "reprogramaciones tardías"} · {item.origins.noShow} {item.origins.noShow === 1 ? "inasistencia" : "inasistencias"}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <Pager page={report.data.page} pageSize={report.data.pageSize} total={report.data.total} onPage={setPage} />
      </>)}
  </section>;
}

export default function CompliancePage() {
  const labs = useCatalogData<{ id: string; name: string }[]>("me/review-laboratories");
  const [selectedLab, setSelectedLab] = useState("");
  const [today, setToday] = useState("");
  const lab = selectedLab || labs.data?.[0]?.id;
  const labName = labs.data?.find(({ id }) => id === lab)?.name;

  // The default period depends on today's date in Colombia, so it is computed in the browser after mounting.
  useEffect(() => setToday(calendarToday.format(new Date())), []);

  return <StudentShell admin laboratoryName={labName}>
    <section aria-labelledby="compliance-heading">
      <h1 id="compliance-heading" tabIndex={-1}>Incumplimientos y seguimiento</h1>
      <p className="catalog-muted">Cancelaciones y reprogramaciones tardías, y usuarios con nota de seguimiento.</p>
      <ReportsTabs current="/reports/compliance" />
      <p className="catalog-card compliance-notice" role="note">
        Esta información incluye datos personales y su acceso es solo para la administración del laboratorio. Cada consulta queda registrada: quién la hizo, cuándo, con qué filtros y cuántos registros se mostraron.
      </p>
      {!labs.data && <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback>}
      {labs.data?.length === 0 && <p className="catalog-card">Su cuenta no tiene un laboratorio asignado.</p>}
      {labs.data && labs.data.length > 1 && <div className="agenda-field">
        <label htmlFor="compliance-lab">Laboratorio</label>
        <select id="compliance-lab" value={lab} onChange={(event) => setSelectedLab(event.target.value)}>
          {labs.data.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
        </select>
      </div>}
      {lab && today && <div key={lab}>
        <LateEventsSection lab={lab} today={today} />
        <FollowUpSection lab={lab} />
      </div>}
    </section>
  </StudentShell>;
}
