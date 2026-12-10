"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { QueryFeedback, Tricolor } from "../catalog/catalog-parts";
import { formatDateTime, formatReservationDate, formatReservationTimeRange } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";
import { FollowUpDialog } from "../reservations/follow-up-note";
import { PracticeDecisionStatus, type PracticeDecision } from "../reservations/practice-decision";
import { reservationStatuses } from "../reservations/reservation-status";
import { recoverSavedRescheduling, ReschedulingDialog, type ReschedulingResult } from "../reservations/rescheduling-dialog";
import { AdministrativeCancellationDialog } from "./administrative-cancellation-dialog";
import { NoShowDialog, type NoShowCandidate } from "./no-show-dialog";
import { PracticeAttendanceDialog, attendanceRecordLabels, type AgendaAttendance } from "./practice-attendance-dialog";
import { EntryScanner } from "../attendance/entry-scanner";

interface Reservation {
  id: string;
  revision: number;
  laboratoryId: string;
  activityId: string;
  activityName: string;
  responsibleName: string;
  responsibleId: string;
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
  training?: boolean;
  canCancel: boolean;
  actualAttendees: number | null;
  canConfirmNoShow: boolean;
  hasFollowUpNote?: boolean;
  hasFollowUpHistory?: boolean;
}

type AgendaAction = { kind: "move" | "cancel" | "follow-up"; reservation: Reservation }
  | { kind: "attendance" | "decision" | "correction"; checkIn?: boolean; reservation: Reservation & { attendance: AgendaAttendance } }
  | { kind: "no-show"; reservation: NoShowCandidate };

interface AgendaContext {
  capacity: number;
  occupancy: { startsAt: string; endsAt: string; people: number; capacity: number }[];
  blocks: { id: string; activityId: string | null; activityName: string | null; startsAt: string; endsAt: string; reason: string }[];
}

interface Slot {
  startsAt: string;
  endsAt: string;
  reservations: Reservation[];
}

type View = "day" | "week";

const bogotaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
});

// Calendar dates are plain AAAA-MM-DD strings in America/Bogota, so the arithmetic is done in UTC.
function addDays(day: string, amount: number) {
  const value = new Date(`${day}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

function weekStart(day: string) {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, weekday === 0 ? -6 : 1 - weekday);
}

const statusLabel = (status: string) => status === "cancelled_by_user" ? "Cancelada por la persona responsable" :
  reservationStatuses.get(status)?.label ?? "Estado sin clasificar";

export function AgendaView({ attendanceOnly = false }: { attendanceOnly?: boolean }) {
  const [date, setDate] = useState(() => bogotaDate.format(new Date()));
  const [laboratory, setLaboratory] = useState("");
  const [activity, setActivity] = useState("");
  const [status, setStatus] = useState("");
  const [view, setView] = useState<View>("day");
  const [action, setAction] = useState<AgendaAction>();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [period, setPeriod] = useState<"current" | "upcoming" | "closed">("current");
  const [search, setSearch] = useState("");
  const scannerTrigger = useRef<HTMLButtonElement>(null);
  const reservationSearch = useRef<HTMLInputElement>(null);
  const [focusAfterScan, setFocusAfterScan] = useState<"scanner" | "search">();
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  const errorFeedback = useRef<HTMLParagraphElement>(null);
  const labs = useCatalogData<{ id: string; name: string }[]>("me/review-laboratories");
  const lab = laboratory || labs.data?.[0]?.id;
  const from = view === "week" && date ? weekStart(date) : date;
  const to = view === "week" && from ? addDays(from, 6) : from;
  const days = from && to ? Array.from({ length: view === "week" ? 7 : 1 }, (_, index) => addDays(from, index)) : [];
  const agenda = useCatalogData<Reservation[]>(lab && from
    ? `laboratories/${lab}/agenda?${new URLSearchParams(view === "week" ? { date: from, to: to! } : { date: from })}` : null);
  // Occupancy and blocks are complementary: if they fail, the reservations are still shown.
  const context = useCatalogData<AgendaContext>(!attendanceOnly && lab && from && to
    ? `laboratories/${lab}/agenda/context?${new URLSearchParams({ from, to })}` : null);
  const { retry } = agenda;
  const retryContext = context.retry;
  const activities = new Map(agenda.data?.map((item) => [item.activityId, item.activityName]));
  const slots = new Map<string, Slot>();
  const slotFor = (startsAt: string, endsAt: string) => {
    const key = `${startsAt}/${endsAt}`;
    let slot = slots.get(key);
    if (!slot) slots.set(key, slot = { startsAt, endsAt, reservations: [] });
    return slot;
  };
  for (const { startsAt, endsAt } of context.data?.occupancy ?? []) slotFor(startsAt, endsAt);
  for (const reservation of agenda.data ?? []) {
    if ((activity && reservation.activityId !== activity) || (status && reservation.status !== status)) continue;
    if (attendanceOnly) {
      const now = Date.now();
      const startsAt = Date.parse(reservation.startsAt);
      const endsAt = Date.parse(reservation.endsAt);
      if (!reservation.attendance || !["confirmed", "in_progress", "completed", "no_show"].includes(reservation.status)) continue;
      if (period === "current" && (startsAt > now || endsAt <= now)) continue;
      if (period === "upcoming" && startsAt <= now) continue;
      if (period === "closed" && endsAt > now) continue;
      const query = search.trim().toLocaleLowerCase("es-CO");
      if (query && ![reservation.reference, reservation.responsibleName].some((value) => value?.toLocaleLowerCase("es-CO").includes(query))) continue;
    }
    slotFor(reservation.startsAt, reservation.endsAt).reservations.push(reservation);
  }
  const occupancy = new Map(context.data?.occupancy.map((item) => [`${item.startsAt}/${item.endsAt}`, item]));
  const visibleBlocks = (context.data?.blocks ?? []).filter((block) => !activity || !block.activityId || block.activityId === activity);
  const hasContent = slots.size > 0 || visibleBlocks.length > 0;
  const SlotHeading = view === "week" ? "h3" : "h2";
  const ReservationHeading = view === "week" ? "h4" : "h3";
  const dayWindow = (day: string) => [new Date(`${day}T00:00:00-05:00`), new Date(`${addDays(day, 1)}T00:00:00-05:00`)] as const;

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

  useEffect(() => {
    if (scannerOpen || !focusAfterScan) return;
    (focusAfterScan === "search" ? reservationSearch : scannerTrigger).current?.focus();
    setFocusAfterScan(undefined);
  }, [scannerOpen, focusAfterScan]);

  const showMove = useCallback((result: ReschedulingResult, laboratoryId: string) => {
    setAction(undefined);
    setLaboratory(laboratoryId);
    setDate(bogotaDate.format(new Date(result.startsAt)));
    setActivity("");
    setStatus("");
    retry();
    retryContext();
    announce(`Reserva reprogramada para el ${formatDateTime(result.startsAt)}.${
      result.status === "pending_approval" ? " La nueva franja quedó pendiente de aprobación." : ""
    }`);
  }, [announce, retry, retryContext]);

  useEffect(() => {
    const now = Date.now();
    const nextBoundary = Math.min(...(agenda.data ?? []).filter(({ attendance, actualAttendees, status }) =>
      status === "confirmed" && (attendance || actualAttendees === null || actualAttendees === 0))
      .flatMap(({ startsAt, endsAt }) => [Date.parse(startsAt), Date.parse(endsAt)])
      .filter((instant) => instant > now));
    if (nextBoundary - now > 86_400_000) return;
    const timer = window.setTimeout(retry, nextBoundary - now + 100);
    return () => window.clearTimeout(timer);
  }, [agenda.data, retry]);

  useEffect(() => {
    if (attendanceOnly) return;
    const controller = new AbortController();
    void recoverSavedRescheduling(controller.signal, true).then((saved) => {
      if (saved && !controller.signal.aborted) showMove(saved.result, saved.laboratoryId);
    }).catch(() => { /* The same operation can be recovered from its dialog. */ });
    return () => controller.abort();
  }, [attendanceOnly, showMove]);

  const filters = <div className="agenda-filters">
    <div className="agenda-field">
      <label htmlFor="agenda-lab">Laboratorio</label>
      <select id="agenda-lab" value={lab} onChange={(event) => { setLaboratory(event.target.value); setActivity(""); }}>
        {labs.data?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </div>
    <div className="agenda-field">
      <label htmlFor="agenda-date">Fecha</label>
      <input id="agenda-date" type="date" value={date} onChange={(event) => { setDate(event.target.value); setActivity(""); }} />
    </div>
    <div className="agenda-field">
      <label htmlFor="agenda-activity">Actividad</label>
      <select id="agenda-activity" value={activity} disabled={!agenda.data} onChange={(event) => setActivity(event.target.value)}>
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
  </div>;

  const now = Date.now();
  const current = (agenda.data ?? []).filter((reservation) => reservation.status === "confirmed" &&
    Date.parse(reservation.startsAt) <= now && now < Date.parse(reservation.endsAt));
  const firstSlot = current[0];
  const sameSlot = current.every((reservation) => reservation.startsAt === firstSlot?.startsAt && reservation.endsAt === firstSlot?.endsAt);
  const slotSummary = firstSlot ? `Franja en curso: ${formatReservationDate(firstSlot.startsAt)} · ${formatReservationTimeRange(firstSlot.startsAt, firstSlot.endsAt)}` : "";
  const currentSummary = current.length ? `${sameSlot ? `${slotSummary} · ` : "Franjas en curso · "}${current.length} ${current.length === 1 ? "reserva confirmada" : "reservas confirmadas"}`
    : "No hay reservas confirmadas en curso para la fecha consultada.";

  if (scannerOpen && lab) return <EntryScanner laboratoryId={lab} summary={currentSummary}
    close={() => {
      setScannerOpen(false);
      setFocusAfterScan("scanner");
    }}
    onSearch={() => {
      setScannerOpen(false);
      setPeriod("current");
      setFocusAfterScan("search");
    }}
    onSuccess={(text) => {
      setScannerOpen(false);
      setPeriod("current");
      retry();
      announce(text);
    }} />;

  return (
    <>
      {attendanceOnly && <p className="catalog-muted">Administración › Ingreso y asistencia</p>}
      <h1 ref={title} tabIndex={-1}>{attendanceOnly ? "Asistencia de la franja" : "Agenda del laboratorio"}</h1>
      <p className="catalog-muted">{attendanceOnly ? (period === "current" ? currentSummary : formatReservationDate(new Date(`${date || bogotaDate.format(new Date())}T05:00:00Z`).toISOString()))
        : "Consulte las reservas, la ocupación y los bloqueos del laboratorio, y gestione sus cambios de franja."}</p>
      <Tricolor />
      <p ref={feedback} role="status" tabIndex={-1} className={message ? "cancellation-success" : "catalog-visually-hidden"}>{message}</p>
      {actionError && <p ref={errorFeedback} tabIndex={-1} role="alert" className="reservation-error">{actionError}</p>}
      {!labs.data ? <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback>
        : labs.data.length === 0 ? <p className="catalog-card">Su cuenta no tiene un laboratorio asignado.</p>
        : <>
          {attendanceOnly ? <>
            <button ref={scannerTrigger} type="button" className="catalog-button attendance-scan-button" onClick={() => {
              setScannerOpen(true);
              setMessage("");
              setActionError("");
              setDate(bogotaDate.format(new Date()));
              setActivity("");
              setStatus("");
            }}>Escanear código QR</button>
            <div className="agenda-view attendance-periods" role="group" aria-label="Periodo de asistencia">
              <button type="button" aria-pressed={period === "current"} onClick={() => setPeriod("current")}>En curso</button>
              <button type="button" aria-pressed={period === "upcoming"} onClick={() => setPeriod("upcoming")}>Próximas</button>
              <button type="button" aria-pressed={period === "closed"} onClick={() => setPeriod("closed")}>Finalizadas</button>
            </div>
            {period === "upcoming" && <div className="attendance-alert warning">
              <strong>Aún no puede registrar asistencia</strong>
              <p>No es posible registrar asistencia antes del inicio de la franja horaria.</p>
            </div>}
            {period === "closed" && <div className="attendance-alert info">
              <strong>Franjas cerradas</strong>
              <p>Revise los registros y el respaldo manual antes de confirmar una posible inasistencia.</p>
            </div>}
            <div className="agenda-field attendance-search">
              <label htmlFor="attendance-search">Buscar reserva</label>
              <input id="attendance-search" ref={reservationSearch} type="search" value={search} placeholder="Código de referencia o nombre del solicitante"
                onChange={(event) => setSearch(event.target.value)} />
            </div>
          </> : <div className="agenda-view" role="group" aria-label="Vista de la agenda">
            <button type="button" aria-pressed={view === "day"} onClick={() => setView("day")}>Día</button>
            <button type="button" aria-pressed={view === "week"} onClick={() => setView("week")}>Semana</button>
            <button type="button" onClick={() => date && setDate(addDays(date, view === "week" ? -7 : -1))}>
              {view === "week" ? "Semana anterior" : "Día anterior"}
            </button>
            <button type="button" onClick={() => date && setDate(addDays(date, view === "week" ? 7 : 1))}>
              {view === "week" ? "Semana siguiente" : "Día siguiente"}
            </button>
          </div>}
          {attendanceOnly ? <details className="attendance-filters">
            <summary>Filtros de asistencia</summary>
            {filters}
          </details> : filters}
          {context.error && <p className="catalog-alert warning" role="status">
            No pudimos consultar la ocupación ni los bloqueos. <button type="button" className="catalog-button secondary" onClick={retryContext}>Reintentar</button>
          </p>}
          {!date ? <p>Seleccione la fecha para consultar la agenda.</p>
            : !agenda.data ? <QueryFeedback error={agenda.error} retry={retry}>Consultando las reservas…</QueryFeedback>
            : !hasContent ? <p className="catalog-card" role="status">No hay reservas que coincidan con la consulta.</p>
            : days.map((day) => {
              const [dayStart, dayEnd] = dayWindow(day);
              const daySlots = [...slots.values()].filter((slot) => bogotaDate.format(new Date(slot.startsAt)) === day)
                .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.endsAt.localeCompare(b.endsAt));
              const dayBlocks = visibleBlocks.filter((block) => new Date(block.startsAt) < dayEnd && new Date(block.endsAt) > dayStart);
              if (view === "week" && daySlots.length === 0 && dayBlocks.length === 0) return (
                <section key={day} className="agenda-day">
                  <h2>{formatReservationDate(dayStart.toISOString())}</h2>
                  <p className="catalog-muted">Sin reservas ni bloqueos.</p>
                </section>
              );
              return (
              <div key={day} className="agenda-day">
              {view === "week" && <h2>{formatReservationDate(dayStart.toISOString())}</h2>}
              {dayBlocks.map((block) => (
                <section key={block.id} className="agenda-block" aria-label="Bloqueo del laboratorio">
                  <span className="badge agenda-block-label">Bloqueo</span>
                  <p><strong>{formatReservationTimeRange(block.startsAt, block.endsAt)}</strong> · {block.activityName ?? "Todo el laboratorio"}</p>
                  <p>Motivo: {block.reason}</p>
                </section>
              ))}
              {daySlots.map(({ startsAt, endsAt, reservations }) => {
              const load = occupancy.get(`${startsAt}/${endsAt}`);
              return (
              <section key={`${startsAt}/${endsAt}`} className="agenda-slot">
                <SlotHeading>{formatReservationTimeRange(startsAt, endsAt)}</SlotHeading>
                {load && <div className="agenda-occupancy">
                  <p>Ocupación: {load.people} de {load.capacity} personas{load.people >= load.capacity ? " · Franja llena" : ""}</p>
                  <meter min={0} max={load.capacity} low={load.capacity * 0.7} high={load.capacity * 0.9} optimum={0}
                    value={Math.min(load.people, load.capacity)} aria-label={`Ocupación de la franja: ${load.people} de ${load.capacity} personas`} />
                </div>}
                {reservations.length === 0 && <p className="catalog-muted">Sin reservas que coincidan en esta franja.</p>}
                <ul className="own-reservation-list">
                  {reservations.map((reservation) => {
                    const attendance = attendanceOnly || !reservation.training ? reservation.attendance : null;
                    const canCheckIn = attendanceOnly && attendance?.canCheckIn;
                    const record = attendance?.attendanceRecord;
                    const canManageAttendance = attendance?.canRecordAttendance || attendance?.canDecidePractice || attendance?.canCorrectAttendance;
                    return (
                      <li key={reservation.id} className="catalog-card agenda-reservation">
                        <div>
                          <ReservationHeading>{attendanceOnly && `${reservation.responsibleName} · `}{reservation.activityName}</ReservationHeading>
                          {!attendanceOnly && <p>Responsable: {reservation.responsibleName}{reservation.courseGroup && <> · {reservation.courseGroup}</>}</p>}
                          <p className="catalog-muted">{attendanceOnly ? <>
                            {reservation.reference && <>Código {reservation.reference} · </>}
                            {reservation.attendees === null ? "Sin cantidad reservada" : `Reservaron ${reservation.attendees}`}
                          </> : <>
                            {reservation.attendees === null ? "Asistentes sin registrar" : `Asistentes: ${reservation.attendees}`}
                            {reservation.reference && <> · Código de referencia {reservation.reference}</>}
                          </>}
                            {attendanceOnly && record && <> · {attendanceRecordLabels[record.source]} · {formatDateTime(record.registeredAt)}
                              {record.registeredBy && ` · ${record.registeredBy}`}</>}</p>
                          {attendanceOnly && reservation.status !== "no_show"
                            ? attendance?.actualAttendees != null
                              ? <span className={`badge reservation-status ${attendance.actualAttendees > 0 ? "success" : "warning"}`}>
                                {attendance.actualAttendees === 0 && reservation.canConfirmNoShow ? "Posible inasistencia" : `Asistieron ${attendance.actualAttendees}`}
                                {attendance.actualAttendees > 0 && reservation.attendees != null && attendance.actualAttendees <= reservation.attendees ? ` de ${reservation.attendees}` : ""}
                              </span>
                              : <span className={`badge reservation-status ${period === "upcoming" ? "neutral" : "warning"}`}>
                                {period === "upcoming" ? "Programada" : reservation.canConfirmNoShow ? "Posible inasistencia" : "Sin registro"}
                              </span>
                            : <span className={`badge reservation-status ${reservationStatuses.get(reservation.status)?.tone ?? "neutral"}`}>
                              {statusLabel(reservation.status)}
                            </span>}
                          {reservation.hasFollowUpNote && <span className="badge reservation-status warning agenda-note">Con nota de seguimiento</span>}
                          {reservation.outcomeReason && <p>Motivo: {reservation.outcomeReason}</p>}
                          {attendance && <>
                            {!attendanceOnly && attendance.entryAt && <p className="catalog-muted">Ingreso por QR: {formatDateTime(attendance.entryAt)}</p>}
                            {!attendanceOnly && <p className="catalog-muted">Asistentes registrados: {attendance.actualAttendees ?? "Sin registro"} · Mínimo de la actividad: {attendance.minimumAttendees}</p>}
                            {attendance.groupAttendees !== undefined && <p className="catalog-muted">
                              Asistentes de la agrupación: {attendance.groupAttendees ?? "Sin registro"}
                            </p>}
                            {attendance.canDecidePractice && <span className="badge reservation-status warning">Asistencia por debajo del mínimo · Decisión pendiente</span>}
                            {attendance.closedWithoutDecision && <span className="badge reservation-status warning">Franja cerrada sin decisión</span>}
                          </>}
                          {reservation.practiceDecision && <PracticeDecisionStatus decision={reservation.practiceDecision} />}
                        </div>
                        {(reservation.canReschedule || reservation.canCancel || canManageAttendance || canCheckIn || (attendanceOnly && period === "upcoming") ||
                          reservation.canConfirmNoShow || reservation.hasFollowUpHistory) && <div className="reservation-actions agenda-actions">
                          {reservation.canConfirmNoShow && <button type="button" className="catalog-button secondary"
                            onClick={(event) => {
                              trigger.current = event.currentTarget;
                              setAction({ kind: "no-show", reservation });
                            }}>Confirmar inasistencia<span className="catalog-visually-hidden"> de {reservation.responsibleName}</span></button>}
                          {reservation.hasFollowUpHistory && <button type="button" className="catalog-button secondary"
                            onClick={(event) => {
                              trigger.current = event.currentTarget;
                              setAction({ kind: "follow-up", reservation });
                            }}>Ver nota de seguimiento<span className="catalog-visually-hidden"> de {reservation.responsibleName}</span></button>}
                          {attendance?.canDecidePractice && <button type="button" className="catalog-button"
                            onClick={(event) => {
                              trigger.current = event.currentTarget;
                              setAction({ kind: "decision", reservation: { ...reservation, attendance } });
                            }}>Decidir si se realiza<span className="catalog-visually-hidden"> la práctica de {reservation.responsibleName}</span></button>}
                          {(canCheckIn || (attendanceOnly && period === "upcoming")) && attendance && <button type="button"
                            className="catalog-button secondary" disabled={!canCheckIn} onClick={(event) => {
                              trigger.current = event.currentTarget;
                              setAction({ kind: "attendance", checkIn: true, reservation: { ...reservation, attendance } });
                            }}>Registrar manualmente</button>}
                          {attendance?.canRecordAttendance && (!attendanceOnly || attendance.actualAttendees !== null) && <button type="button" className={`catalog-button${attendance.canDecidePractice ? " secondary" : ""}`}
                            onClick={(event) => {
                              trigger.current = event.currentTarget;
                              setAction({ kind: "attendance", reservation: { ...reservation, attendance } });
                            }}>{attendance.actualAttendees === null ? "Registrar asistencia" : "Actualizar asistencia"}
                            <span className="catalog-visually-hidden"> de {reservation.responsibleName}</span></button>}
                          {attendance?.canCorrectAttendance && <button type="button" className="catalog-button secondary"
                            onClick={(event) => {
                              trigger.current = event.currentTarget;
                              setAction({ kind: "correction", reservation: { ...reservation, attendance } });
                            }}>Corregir asistencia<span className="catalog-visually-hidden"> de {reservation.responsibleName}</span></button>}
                          {!attendanceOnly && reservation.canReschedule && <button type="button" className="catalog-button"
                            onClick={(event) => {
                              trigger.current = event.currentTarget;
                              setAction({ kind: "move", reservation });
                            }}>Reprogramar<span className="catalog-visually-hidden"> reserva de {reservation.responsibleName}</span></button>}
                          {!attendanceOnly && reservation.canCancel && <button type="button" className="catalog-button secondary"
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
              );
              })}
              </div>
              );
            })}
        </>}
      {action?.kind === "move" && <ReschedulingDialog administrative reservation={action.reservation} onClose={close}
        onSuccess={(result) => showMove(result, action.reservation.laboratoryId)} />}
      {action?.kind === "cancel" && <AdministrativeCancellationDialog reservation={action.reservation} onClose={close} onSuccess={() => {
        setAction(undefined);
        setStatus("");
        retry();
        retryContext();
        announce("Cancelada por el laboratorio. Se liberó el cupo de la reserva.");
      }} />}
      {action?.kind === "no-show" && <NoShowDialog reservation={action.reservation} onClose={close} onSuccess={() => {
        setAction(undefined);
        setStatus("");
        retry();
        retryContext();
        announce("Inasistencia confirmada. Se registró el incumplimiento.");
      }} />}
      {action?.kind === "follow-up" && <FollowUpDialog laboratoryId={action.reservation.laboratoryId}
        userId={action.reservation.responsibleId} responsibleName={action.reservation.responsibleName} onClose={() => close(false)} />}
      {(action?.kind === "attendance" || action?.kind === "decision" || action?.kind === "correction") && <PracticeAttendanceDialog kind={action.kind} byPlace={attendanceOnly || action.kind === "correction"} checkIn={action.checkIn}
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
