"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { type WaitlistEntry, type WaitlistType, waitlistStates } from "../../catalog/catalog-api";
import { QueryFeedback } from "../../catalog/catalog-parts";
import { formatReservationDate, formatReservationTimeRange } from "../../catalog/reservation-dates";
import { useCatalogData } from "../../catalog/use-catalog-data";
import { type ReviewLaboratory, ReviewLaboratorySelector } from "../review-laboratory";

type WaitlistView = "active" | "resolved";

interface WaitlistGroup {
  activityId: string;
  activityName: string;
  timeSlotId: string;
  startsAt: string;
  endsAt: string;
  type: WaitlistType;
  requests: (Pick<WaitlistEntry, "id" | "attendees" | "acceptsOtherSlot" | "status"> & { applicantName: string })[];
  metrics: { availableAttendees: number; pendingRequests: number } |
    { accumulatedAttendees: number; missingAttendees: number } | null;
}

const statusTones = { waiting: "warning", withdrawn: "neutral", expired: "neutral", converted: "success", rejected: "error" };
const bogotaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
});

function WaitlistCard({ group }: { group: WaitlistGroup }) {
  const { metrics } = group;
  return <article className="catalog-card review-card">
    <h2>{group.activityName}</h2>
    <p><time dateTime={group.startsAt}>{formatReservationDate(group.startsAt)}</time>
      {` · ${formatReservationTimeRange(group.startsAt, group.endsAt)}`}</p>
    {metrics && ("availableAttendees" in metrics
      ? <dl className="reservation-deadlines">
        <div><dt>Cupos disponibles</dt><dd>{metrics.availableAttendees}</dd></div>
        <div><dt>Solicitudes pendientes de asignación</dt><dd>{metrics.pendingRequests}</dd></div>
      </dl>
      : <section className="waitlist-demand" aria-label="Demanda de la franja">
        <h3>Demanda de la franja</h3>
        <dl className="reservation-deadlines">
          <div><dt>Asistentes acumulados</dt><dd>{metrics.accumulatedAttendees}</dd></div>
          <div><dt>Asistentes faltantes</dt><dd>{metrics.missingAttendees}</dd></div>
        </dl>
      </section>)}
    <ol className="waitlist-requests" aria-label="Solicitudes por orden de llegada">
      {group.requests.map((request) => <li key={request.id}>
        <header>
          <h3>{request.applicantName}</h3>
          <span className={`badge reservation-status ${statusTones[request.status]}`}>{waitlistStates[request.status]}</span>
        </header>
        <dl className="reservation-details">
          <div><dt>Solicitud</dt><dd>#{request.id}</dd></div>
          <div><dt>Asistentes</dt><dd>{request.attendees ?? "Sin registro"}</dd></div>
          <div><dt>Preferencia horaria</dt><dd>{request.acceptsOtherSlot ? "Acepta otra franja" : "Solo esta franja"}</dd></div>
        </dl>
      </li>)}
    </ol>
  </article>;
}

export default function LaboratoryWaitlistsPage() {
  const labs = useCatalogData<ReviewLaboratory[]>("me/review-laboratories");
  const [selectedLab, setSelectedLab] = useState("");
  const [type, setType] = useState<WaitlistType>("availability");
  const [view, setView] = useState<WaitlistView>("active");
  const [date, setDate] = useState(() => bogotaDate.format(new Date()));
  const results = useRef<HTMLDivElement>(null);
  const lab = selectedLab || labs.data?.[0]?.id;
  const canQuery = view === "active" || Boolean(date);
  const query = new URLSearchParams({ type, view, ...(view === "resolved" && { date }) });
  const queue = useCatalogData<WaitlistGroup[]>(lab && canQuery ? `laboratories/${lab}/waitlist-entries?${query}` : null);

  return <section className="review-page" aria-labelledby="laboratory-waitlists-heading">
    <nav className="breadcrumbs" aria-label="Ruta de navegación">
      <Link href="/reviews">Solicitudes</Link><span aria-hidden="true">›</span><span aria-current="page">Listas de espera</span>
    </nav>
    <h1 id="laboratory-waitlists-heading">Listas de espera</h1>
    {!labs.data && <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback>}
    {labs.data?.length === 0 && <p className="catalog-card review-card">Su cuenta no tiene un laboratorio asignado.</p>}
    {lab && labs.data && <>
      <ReviewLaboratorySelector laboratories={labs.data} value={lab} onChange={setSelectedLab} />
      <div className="review-filters waitlist-filters" role="group" aria-label="Tipo de lista de espera">
        <button type="button" aria-pressed={type === "availability"} onClick={() => setType("availability")}>Falta de cupo</button>
        <button type="button" aria-pressed={type === "incomplete_minimum"} onClick={() => setType("incomplete_minimum")}>Mínimo incompleto</button>
      </div>
      <div className="review-filters waitlist-filters" role="group" aria-label="Estado de las solicitudes">
        <button type="button" aria-pressed={view === "active"} onClick={() => setView("active")}>Activas</button>
        <button type="button" aria-pressed={view === "resolved"} onClick={() => setView("resolved")}>Resueltas</button>
      </div>
      {view === "resolved" && <label className="review-lab waitlist-date">Fecha de la franja
        <input type="date" required value={date} onChange={(event) => setDate(event.target.value)} />
      </label>}
      <div ref={results} tabIndex={-1} role="region" aria-label="Resultados de las listas de espera">
        {!canQuery && <p role="status">Seleccione la fecha de la franja.</p>}
        {canQuery && !queue.data && <QueryFeedback error={queue.error} retry={() => { results.current?.focus(); queue.retry(); }}>
          Consultando las listas de espera…
        </QueryFeedback>}
        {queue.data?.length === 0 && <p className="catalog-card review-card" role="status">
          {view === "active" ? "No hay solicitudes activas en esta lista." : "No hay solicitudes resueltas para esta fecha."}
        </p>}
        {queue.data && queue.data.length > 0 && <ul className="review-list">
          {queue.data.map((group) => <li key={`${group.timeSlotId}:${group.type}`}><WaitlistCard group={group} /></li>)}
        </ul>}
      </div>
    </>}
  </section>;
}
