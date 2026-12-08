"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { QueryFeedback, Tricolor } from "../catalog/catalog-parts";
import { formatDateTime, formatReservationTimeRange } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";
import { PracticeDecisionStatus, type PracticeDecision } from "../reservations/practice-decision";
import { reservationStatuses } from "../reservations/reservation-status";
import { recoverSavedRescheduling, ReschedulingDialog, type ReschedulingResult } from "../reservations/rescheduling-dialog";
import { AdministrativeCancellationDialog } from "./administrative-cancellation-dialog";
import { PracticeAttendanceDialog, type AgendaAttendance } from "./practice-attendance-dialog";

interface Reservation {
  id: string;
  revision: number;
  laboratoryId: string;
  activityId: string;
  activityName: string;
  responsibleName: string;
  courseGroup?: string | null;
  reference: string | null;
  startsAt: string;
  endsAt: string;
  attendees: number | null;
  status: string;
  outcomeReason: string | null;
  practiceDecision?: PracticeDecision | null;
  attendance?: AgendaAttendance | null;
  canReschedule: boolean;
  canCancel: boolean;
}

type AgendaAction = { kind: "move" | "cancel"; reservation: Reservation }
  | { kind: "attendance" | "decision"; reservation: Reservation & { attendance: AgendaAttendance } };

const bogotaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
});
const statusLabel = (status: string) => status === "cancelled_by_user" ? "Cancelada por la persona responsable" :
  reservationStatuses.get(status)?.label ?? "Estado sin clasificar";

export default function AgendaPage() {
  const [date, setDate] = useState(() => bogotaDate.format(new Date()));
  const [laboratory, setLaboratory] = useState("");
  const [activity, setActivity] = useState("");
  const [status, setStatus] = useState("");
  const [action, setAction] = useState<AgendaAction>();
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  const errorFeedback = useRef<HTMLParagraphElement>(null);
  const labs = useCatalogData<{ id: string; name: string }[]>("me/review-laboratories");
  const lab = laboratory || labs.data?.[0]?.id;
  const agenda = useCatalogData<Reservation[]>(lab && date ? `laboratories/${lab}/agenda?${new URLSearchParams({ date })}` : null);
  const { retry } = agenda;
  const activities = new Map(agenda.data?.map((item) => [item.activityId, item.activityName]));
  const grouped = new Map<string, Reservation[]>();
  for (const reservation of agenda.data ?? []) {
    if ((activity && reservation.activityId !== activity) || (status && reservation.status !== status)) continue;
    const key = `${reservation.startsAt}/${reservation.endsAt}`;
    const group = grouped.get(key);
    if (group) group.push(reservation);
    else grouped.set(key, [reservation]);
  }

  const announce = useCallback((text: string) => {
    setActionError("");
    setMessage(text);
    requestAnimationFrame(() => feedback.current?.focus());
  }, []);

  function close(refresh: boolean) {
    setAction(undefined);
    if (refresh) retry();
    requestAnimationFrame(() => (trigger.current?.isConnected ? trigger.current : title.current)?.focus());
  }

  const showMove = useCallback((result: ReschedulingResult, laboratoryId: string) => {
    setAction(undefined);
    setLaboratory(laboratoryId);
    setDate(bogotaDate.format(new Date(result.startsAt)));
    setActivity("");
    setStatus("");
    retry();
    announce(`Reserva reprogramada para el ${formatDateTime(result.startsAt)}.${
      result.status === "pending_approval" ? " La nueva franja quedó pendiente de aprobación." : ""
    }`);
  }, [announce, retry]);

  useEffect(() => {
    const now = Date.now();
    const nextBoundary = Math.min(...(agenda.data ?? []).filter(({ attendance, status }) => attendance && status === "confirmed")
      .flatMap(({ startsAt, endsAt }) => [Date.parse(startsAt), Date.parse(endsAt)])
      .filter((instant) => instant > now));
    if (nextBoundary - now > 86_400_000) return;
    const timer = window.setTimeout(retry, nextBoundary - now + 100);
    return () => window.clearTimeout(timer);
  }, [agenda.data, retry]);

  useEffect(() => {
    const controller = new AbortController();
    void recoverSavedRescheduling(controller.signal, true).then((saved) => {
      if (saved && !controller.signal.aborted) showMove(saved.result, saved.laboratoryId);
    }).catch(() => { /* The same operation can be recovered from its dialog. */ });
    return () => controller.abort();
  }, [showMove]);

  return (
    <>
      <h1 ref={title} tabIndex={-1}>Agenda del laboratorio</h1>
      <p className="catalog-muted">Consulte las reservas del día y gestione sus cambios de franja.</p>
      <Tricolor />
      <p ref={feedback} role="status" tabIndex={-1} className={message ? "cancellation-success" : "catalog-visually-hidden"}>{message}</p>
      {actionError && <p ref={errorFeedback} tabIndex={-1} role="alert" className="reservation-error">{actionError}</p>}
      {!labs.data ? <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback>
        : labs.data.length === 0 ? <p className="catalog-card">Su cuenta no tiene un laboratorio asignado.</p>
        : <>
          <div className="agenda-filters">
            <div className="agenda-field">
              <label htmlFor="agenda-lab">Laboratorio</label>
              <select id="agenda-lab" value={lab} onChange={(event) => { setLaboratory(event.target.value); setActivity(""); }}>
                {labs.data.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </div>
            <div className="agenda-field">
              <label htmlFor="agenda-date">Fecha</label>
              <input id="agenda-date" type="date" value={date}
                onChange={(event) => { setDate(event.target.value); setActivity(""); }} />
            </div>
            <div className="agenda-field">
              <label htmlFor="agenda-activity">Actividad</label>
              <select id="agenda-activity" value={activity} disabled={!agenda.data}
                onChange={(event) => setActivity(event.target.value)}>
                <option value="">Todas las actividades</option>
                {[...activities].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </div>
            <div className="agenda-field">
              <label htmlFor="agenda-status">Estado</label>
              <select id="agenda-status" value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">Todos los estados</option>
                {[...reservationStatuses.keys()].map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}
              </select>
            </div>
            <button className="catalog-button secondary" type="button" onClick={() => {
              setDate(bogotaDate.format(new Date())); setActivity("");
            }}>Hoy</button>
          </div>
          {!date ? <p>Seleccione la fecha para consultar la agenda.</p>
            : !agenda.data ? <QueryFeedback error={agenda.error} retry={retry}>Consultando las reservas…</QueryFeedback>
            : grouped.size === 0 ? <p className="catalog-card" role="status">No hay reservas que coincidan con la consulta.</p>
            : [...grouped].map(([key, reservations]) => (
              <section key={key} className="agenda-slot">
                <h2>{formatReservationTimeRange(reservations[0].startsAt, reservations[0].endsAt)}</h2>
                <ul className="own-reservation-list">
                  {reservations.map((reservation) => {
                    const { attendance } = reservation;
                    const canManageAttendance = attendance?.canRecordAttendance || attendance?.canDecidePractice;
                    return (
                      <li key={reservation.id} className="catalog-card agenda-reservation">
                        <div>
                          <h3>{reservation.activityName}</h3>
                          <p>Responsable: {reservation.responsibleName}{reservation.courseGroup && <> · {reservation.courseGroup}</>}</p>
                          <p className="catalog-muted">{reservation.attendees === null ? "Asistentes sin registrar" : `Asistentes: ${reservation.attendees}`}
                            {reservation.reference && <> · Código de referencia {reservation.reference}</>}</p>
                          <span className={`badge reservation-status ${reservationStatuses.get(reservation.status)?.tone ?? "neutral"}`}>
                            {statusLabel(reservation.status)}
                          </span>
                          {reservation.outcomeReason && <p>Motivo: {reservation.outcomeReason}</p>}
                          {attendance && <>
                            <p className="catalog-muted">Asistentes registrados: {attendance.actualAttendees ?? "Sin registro"} · Mínimo de la actividad: {attendance.minimumAttendees}</p>
                            {attendance.canDecidePractice && <span className="badge reservation-status warning">Asistencia por debajo del mínimo · Decisión pendiente</span>}
                            {attendance.closedWithoutDecision && <span className="badge reservation-status warning">Franja cerrada sin decisión</span>}
                          </>}
                          {reservation.practiceDecision && <PracticeDecisionStatus decision={reservation.practiceDecision} />}
                        </div>
                        {(reservation.canReschedule || reservation.canCancel || canManageAttendance) && <div className="reservation-actions agenda-actions">
                          {attendance?.canDecidePractice && <button type="button" className="catalog-button"
                            onClick={(event) => {
                              trigger.current = event.currentTarget;
                              setAction({ kind: "decision", reservation: { ...reservation, attendance } });
                            }}>Decidir si se realiza<span className="catalog-visually-hidden"> la práctica de {reservation.responsibleName}</span></button>}
                          {attendance?.canRecordAttendance && <button type="button" className={`catalog-button${attendance.canDecidePractice ? " secondary" : ""}`}
                            onClick={(event) => {
                              trigger.current = event.currentTarget;
                              setAction({ kind: "attendance", reservation: { ...reservation, attendance } });
                            }}>{attendance.actualAttendees === null ? "Registrar asistencia" : "Actualizar asistencia"}
                            <span className="catalog-visually-hidden"> de {reservation.responsibleName}</span></button>}
                          {reservation.canReschedule && <button type="button" className="catalog-button"
                            onClick={(event) => {
                              trigger.current = event.currentTarget;
                              setAction({ kind: "move", reservation });
                            }}>Reprogramar<span className="catalog-visually-hidden"> reserva de {reservation.responsibleName}</span></button>}
                          {reservation.canCancel && <button type="button" className="catalog-button secondary"
                            onClick={(event) => {
                              trigger.current = event.currentTarget;
                              setAction({ kind: "cancel", reservation });
                            }}>Cancelar reserva<span className="catalog-visually-hidden"> de {reservation.responsibleName}</span></button>}
                        </div>}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
        </>}
      {action?.kind === "move" && <ReschedulingDialog administrative reservation={action.reservation} onClose={close}
        onSuccess={(result) => showMove(result, action.reservation.laboratoryId)} />}
      {action?.kind === "cancel" && <AdministrativeCancellationDialog reservation={action.reservation} onClose={close} onSuccess={() => {
        setAction(undefined);
        setStatus("");
        retry();
        announce("Cancelada por el laboratorio. Se liberó el cupo de la reserva.");
      }} />}
      {(action?.kind === "attendance" || action?.kind === "decision") && <PracticeAttendanceDialog kind={action.kind}
        reservation={action.reservation} onClose={close} onSuccess={(text) => {
          setAction(undefined);
          retry();
          announce(text);
        }} onConflict={(text) => {
          setAction(undefined);
          setMessage("");
          setActionError(text);
          retry();
          requestAnimationFrame(() => errorFeedback.current?.focus());
        }} />}
    </>
  );
}
