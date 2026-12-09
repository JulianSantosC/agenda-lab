"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { QueryFeedback, Tricolor } from "../catalog/catalog-parts";
import { formatReservationDate, formatReservationTimeRange, reservationCalendarDate } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";
import { CancellationDialog, type CancellationResult } from "../reservations/cancellation-dialog";
import { OwnFollowUpNotes, type FollowUpNote } from "../reservations/follow-up-note";
import { reservationStatuses } from "../reservations/reservation-status";
import { ReservationQr } from "../reservations/reservation-qr";
import { PracticeDecisionStatus, type PracticeDecision } from "../reservations/practice-decision";

interface Practice {
  id: string;
  laboratoryId: string;
  laboratoryName: string;
  courseGroup?: string | null;
  activityId: string;
  activityName: string;
  startsAt: string;
  endsAt: string;
  attendees: number | null;
  actualAttendees: number | null;
  status: string;
  revision: number;
  canCancel: boolean;
  outcomeReason: string | null;
  practiceDecision?: PracticeDecision | null;
  cancellationType: CancellationResult["cancellationType"] | null;
}

const emptyFilters = { courseGroup: "", activity: "", from: "", to: "" };

function activityKey(practice: Practice) {
  return `${practice.laboratoryId}:${practice.activityId}`;
}

function attendanceStatus({ actualAttendees, attendees, status }: Practice) {
  if (!actualAttendees || !attendees || !["confirmed", "in_progress", "completed"].includes(status)) return;
  return actualAttendees === attendees
    ? { label: "Asistencia completa", tone: "success" }
    : { label: "Asistencia parcial", tone: "warning" };
}

export default function PracticesPage() {
  return <Suspense fallback={<p role="status">Consultando sus prácticas…</p>}><Practices /></Suspense>;
}

function Practices() {
  const { data, error, retry } = useCatalogData<{ upcoming: Practice[]; past: Practice[] }>("me/group-reservations");
  const { data: notes, error: noteError, retry: retryNotes } = useCatalogData<FollowUpNote[]>("me/follow-up");
  const [filters, setFilters] = useState(emptyFilters);
  const [selected, setSelected] = useState<Practice>();
  const [message, setMessage] = useState("");
  const [cancelled, setCancelled] = useState<Record<string, CancellationResult>>({});
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  const linkedRow = useRef<HTMLTableRowElement>(null);
  const focusedLink = useRef("");
  const search = useSearchParams();
  const link = `${search.get("laboratoryId")}-${search.get("reservationId")}`;
  const practices = data ? [...data.upcoming, ...data.past] : undefined;
  const upcoming = new Set(data?.upcoming);
  const courses = [...new Set(practices?.flatMap(({ courseGroup }) => courseGroup ? [courseGroup] : []))]
    .sort((left, right) => left.localeCompare(right, "es-CO"));
  const activities = [...new Map(practices?.map((practice) => [activityKey(practice),
    `${practice.activityName} · ${practice.laboratoryName}`])).entries()]
    .sort(([, left], [, right]) => left.localeCompare(right, "es-CO"));
  const invalidRange = Boolean(filters.from && filters.to && filters.from > filters.to);
  const visiblePractices = invalidRange ? [] : practices?.filter((practice) => {
    if (filters.courseGroup && practice.courseGroup !== filters.courseGroup) return false;
    if (filters.activity && activityKey(practice) !== filters.activity) return false;
    if (!filters.from && !filters.to) return true;
    const date = reservationCalendarDate(practice.startsAt);
    return (!filters.from || date >= filters.from) && (!filters.to || date <= filters.to);
  });

  useEffect(() => {
    if (focusedLink.current !== link && linkedRow.current) {
      focusedLink.current = link;
      linkedRow.current.focus();
    }
  }, [data, filters, link]);

  function close(refresh: boolean) {
    setSelected(undefined);
    if (refresh) { retry(); retryNotes(); }
    requestAnimationFrame(() => (trigger.current?.isConnected ? trigger.current : heading.current)?.focus());
  }

  function complete(result: CancellationResult) {
    if (!selected) return;
    setCancelled((items) => ({ ...items, [`${selected.laboratoryId}-${selected.id}`]: result }));
    setSelected(undefined);
    retry();
    if (result.cancellationType === "late") retryNotes();
    setMessage(result.cancellationType === "late"
      ? "La práctica quedó cancelada. La cancelación fue tardía y cuenta como incumplimiento."
      : "La práctica quedó cancelada dentro del plazo.");
    requestAnimationFrame(() => feedback.current?.focus());
  }

  return (
    <>
      <h1 ref={heading} tabIndex={-1}>Mis prácticas</h1>
      <p className="catalog-muted">Consulte las reservas que hizo para sus grupos y la asistencia que registró el laboratorio.</p>
      <Link href="/catalog" className="catalog-button">Reservar para un grupo</Link>
      <Tricolor />
      <p ref={feedback} tabIndex={-1} role="status" className={message ? "cancellation-success" : "catalog-visually-hidden"}>{message}</p>
      <OwnFollowUpNotes data={notes} error={noteError} retry={retryNotes} />
      {!!practices?.length && <div role="group" aria-label="Filtrar prácticas" className="practice-filters">
        <label>Curso o grupo
          <select value={filters.courseGroup} onChange={(event) => setFilters({ ...filters, courseGroup: event.target.value })}>
            <option value="">Todos mis grupos</option>
            {courses.map((course) => <option key={course} value={course}>{course}</option>)}
          </select>
        </label>
        <label>Actividad
          <select value={filters.activity} onChange={(event) => setFilters({ ...filters, activity: event.target.value })}>
            <option value="">Todas las actividades</option>
            {activities.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <fieldset>
          <legend>Fechas</legend>
          <div className="practice-date-range">
            <label>Desde
              <input type="date" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })}
                aria-invalid={invalidRange || undefined} aria-describedby={invalidRange ? "practice-range-error" : undefined} />
            </label>
            <label>Hasta
              <input type="date" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })}
                aria-invalid={invalidRange || undefined} aria-describedby={invalidRange ? "practice-range-error" : undefined} />
            </label>
          </div>
          {invalidRange && <p className="form-error" id="practice-range-error" role="alert">
            La fecha final debe ser igual o posterior a la inicial.
          </p>}
        </fieldset>
        <button type="button" className="catalog-button secondary" onClick={() => setFilters(emptyFilters)}>Limpiar filtros</button>
      </div>}
      {!!visiblePractices?.length && <p role="status" className="catalog-visually-hidden">{visiblePractices.length === 1
        ? "Se muestra una práctica." : `Se muestran ${visiblePractices.length} prácticas.`}</p>}
      {!practices ? <QueryFeedback error={error} retry={retry}>Consultando sus prácticas…</QueryFeedback>
        : practices.length === 0 ? <p className="catalog-card" role="status">Todavía no tiene reservas de grupo.</p>
        : invalidRange ? null
        : !visiblePractices?.length ? <p className="catalog-card" role="status">No hay prácticas que coincidan con los filtros.</p>
        : (
          <table className="practices-table" aria-label="Reservas de grupo" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Curso o grupo</th>
                <th scope="col" role="columnheader">Actividad y laboratorio</th>
                <th scope="col" role="columnheader">Fecha y hora</th>
                <th scope="col" role="columnheader" className="practice-count">Asistentes declarados</th>
                <th scope="col" role="columnheader" className="practice-count">Asistentes registrados</th>
                <th scope="col" role="columnheader">Estado</th>
                <th scope="col" role="columnheader">Acciones</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {visiblePractices.map((practice) => {
                const key = `${practice.laboratoryId}-${practice.id}`;
                const result = cancelled[key];
                const status = reservationStatuses.get(result?.status ?? practice.status);
                const late = (result?.cancellationType ?? practice.cancellationType) === "late";
                const attendance = !result && !upcoming.has(practice) ? attendanceStatus(practice) : undefined;
                return (
                  <tr key={key} role="row" {...(link === key ? { ref: linkedRow, tabIndex: -1 } : {})}>
                    <td role="cell"><strong>{practice.courseGroup || "Sin curso registrado"}</strong></td>
                    <td role="cell">{practice.activityName}<span className="catalog-muted">{practice.laboratoryName}</span></td>
                    <td role="cell"><time dateTime={practice.startsAt}>{formatReservationDate(practice.startsAt)}</time>
                      <span>{formatReservationTimeRange(practice.startsAt, practice.endsAt)}</span></td>
                    <td role="cell"><span className="practices-mobile-label">Asistentes declarados</span>{practice.attendees ?? "Sin registrar"}</td>
                    <td role="cell"><span className="practices-mobile-label">Asistentes registrados</span>{practice.actualAttendees ?? "Sin registro"}</td>
                    <td role="cell"><div className="practice-badges">
                      <span className={`badge reservation-status ${status?.tone ?? "neutral"}`}>
                        {late ? "Cancelada · Tardía" : status?.label ?? "Estado sin clasificar"}
                      </span>
                      {attendance && <span className={`badge reservation-status ${attendance.tone}`}>{attendance.label}</span>}
                    </div>{practice.outcomeReason && <p className="catalog-muted">Motivo: {practice.outcomeReason}</p>}
                    {practice.practiceDecision && <PracticeDecisionStatus decision={practice.practiceDecision} />}</td>
                    <td role="cell"><div className="reservation-actions practice-actions">
                    {!result && practice.status === "confirmed" && upcoming.has(practice) &&
                      <ReservationQr key={practice.revision} reservation={practice} />}
                    {practice.canCancel && !result && <button type="button" className="catalog-button secondary"
                      onClick={(event) => { trigger.current = event.currentTarget; setSelected(practice); }}>Cancelar
                      <span className="catalog-visually-hidden"> práctica de {practice.activityName}</span>
                    </button>}</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      {selected && <CancellationDialog reservation={selected} onClose={close} onSuccess={complete} />}
    </>
  );
}
