"use client";

import Link from "next/link";
import { type KeyboardEvent, Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QueryFeedback, Tricolor } from "../catalog/catalog-parts";
import { formatDateTime, formatReservationDate, formatReservationTimeRange } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";
import { recoverSavedRescheduling, ReschedulingDialog, type ReschedulingResult } from "./rescheduling-dialog";
import { CancellationDialog, type CancellationResult, type CancellationType } from "./cancellation-dialog";

interface Reservation {
  id: string;
  laboratoryId: string;
  laboratoryName: string;
  activityName: string;
  reference: string | null;
  status: string;
  attendees: number | null;
  startsAt: string;
  endsAt: string;
  cancellationDeadline: string | null;
  rescheduleDeadline: string | null;
  cancellationDeadlinePassed: boolean | null;
  canCancel: boolean;
  canReschedule: boolean;
  revision: number;
  cancellationType: CancellationType | null;
  cancelledAt: string | null;
  rescheduleDeadlinePassed: boolean | null;
  reviews: string[];
  outcomeReason: string | null;
}

type Period = "upcoming" | "past";

const periods = [
  { key: "upcoming", label: "Próximas", empty: "No tiene reservas próximas." },
  { key: "past", label: "Pasadas", empty: "No tiene reservas pasadas." },
] as const;

const statuses = new Map<string, { label: string; tone: string; description: string }>([
  ["pending_approval", { label: "Pendiente de aprobación", tone: "warning", description: "Su solicitud está en revisión." }],
  ["pending_training_approval", { label: "Pendiente de aprobación de capacitación", tone: "warning", description: "Está pendiente la aprobación relacionada con la capacitación." }],
  ["pending_spot_availability", { label: "Pendiente de cupo", tone: "warning", description: "Aún se está a la espera de cupo." }],
  ["confirmed", { label: "Confirmada", tone: "success", description: "Su cupo está confirmado." }],
  ["in_progress", { label: "En curso", tone: "", description: "La reserva está en curso." }],
  ["completed", { label: "Finalizada", tone: "neutral", description: "La reserva terminó y se registró como finalizada." }],
  ["cancelled_by_user", { label: "Cancelada por usted", tone: "neutral", description: "Usted canceló la reserva." }],
  ["cancelled_by_lab", { label: "Cancelada por el laboratorio", tone: "neutral", description: "El laboratorio canceló la reserva." }],
  ["rejected", { label: "Rechazada", tone: "error", description: "La solicitud de reserva fue rechazada." }],
  ["no_show", { label: "Inasistencia", tone: "error", description: "El laboratorio registró una inasistencia." }],
  ["expired", { label: "Vencida", tone: "neutral", description: "Terminó el plazo de aprobación de la solicitud." }],
]);

function Deadline({ label, value, passed }: { label: string; value: string | null; passed: boolean | null }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value ? <>{passed ? "Venció el " : "Hasta el "}<time dateTime={value}>{formatDateTime(value)}</time></> : "Sin plazo registrado"}
        {passed && <span className="badge reservation-status error">Vencido</span>}
      </dd>
    </div>
  );
}

function Deadlines({ reservation }: { reservation: Reservation }) {
  return (
    <dl className="reservation-deadlines">
      <Deadline label="Cancelar sin incumplimiento" value={reservation.cancellationDeadline} passed={reservation.cancellationDeadlinePassed} />
      <Deadline label="Reprogramar sin incumplimiento" value={reservation.rescheduleDeadline} passed={reservation.rescheduleDeadlinePassed} />
    </dl>
  );
}

function DeadlineNotice({ reservation }: { reservation: Reservation }) {
  const { cancellationDeadlinePassed, rescheduleDeadlinePassed } = reservation;
  if (reservation.status !== "confirmed" || (!cancellationDeadlinePassed && !rescheduleDeadlinePassed)) return null;
  return (
    <div className="reservation-notice deadline-notice">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/availability/deadline-warning.svg" alt="" width="24" height="24" />
      <div>
        <strong>{cancellationDeadlinePassed && rescheduleDeadlinePassed
          ? "Plazos sin incumplimiento vencidos"
          : "Plazo sin incumplimiento vencido"}</strong>
        {cancellationDeadlinePassed && <p>Si cancela después del plazo y antes de que empiece la franja, se registra como cancelación tardía.</p>}
        {rescheduleDeadlinePassed && <p>Una reprogramación fuera del plazo se registra como tardía.</p>}
      </div>
    </div>
  );
}

function ReservationCard({ reservation, period, onCancel, onReschedule }: {
  reservation: Reservation;
  period: Period;
  onCancel: (trigger: HTMLButtonElement) => void;
  onReschedule: (trigger: HTMLButtonElement) => void;
}) {
  const { activityName, laboratoryName, startsAt, endsAt, attendees, reference } = reservation;
  const status = statuses.get(reservation.status);
  const cancelled = reservation.status === "cancelled_by_user" && reservation.cancellationType;
  const label = cancelled ? (cancelled === "late" ? "Cancelada · Tardía" : "Cancelada · Oportuna") : status?.label;
  return (
    <article className="catalog-card own-reservation">
      <header className="own-reservation-heading">
        <h2>{activityName}</h2>
        <span className={`badge reservation-status ${status?.tone ?? "neutral"}`}>{label ?? "Estado sin clasificar"}</span>
      </header>
      <p className="catalog-muted">{laboratoryName}</p>
      <p className="reservation-slot">
        <time dateTime={startsAt}>{formatReservationDate(startsAt)}</time> · {formatReservationTimeRange(startsAt, endsAt)}
      </p>
      <p className="catalog-muted">
        {attendees === null ? "Asistentes sin registrar" : `${attendees} ${attendees === 1 ? "asistente" : "asistentes"}`}
        {reference && <> · Código de referencia <strong>{reference}</strong></>}
      </p>
      {Boolean(reservation.reviews?.length) && <p>Revisiones pendientes: {reservation.reviews.map((review) =>
        review === "admin_approval" ? "Aprobación del administrador" : "Aval docente").join(" · ")}</p>}
      {reservation.outcomeReason && <p>Motivo: {reservation.outcomeReason}</p>}
      {reservation.cancelledAt && <p>Cancelada el <time dateTime={reservation.cancelledAt}>
        {formatDateTime(reservation.cancelledAt)}</time></p>}
      {period === "upcoming" ? (
        <>
          <Deadlines reservation={reservation} />
          <DeadlineNotice reservation={reservation} />
          <div className="reservation-actions own-reservation-actions">
          {reservation.canReschedule && <button type="button" className="catalog-button secondary"
            onClick={(event) => onReschedule(event.currentTarget)}>Reprogramar<span className="catalog-visually-hidden"> reserva de {activityName}</span></button>}
          {reservation.canCancel && <button type="button" className="catalog-button secondary cancel-reservation"
            onClick={(event) => onCancel(event.currentTarget)}>Cancelar reserva
            <span className="catalog-visually-hidden"> de {activityName}</span>
          </button>}
          </div>
        </>
      ) : (
        <details className="past-reservation-details">
          <summary className="catalog-button secondary">Ver detalle<span className="catalog-visually-hidden"> de {activityName}</span></summary>
          <Deadlines reservation={reservation} />
        </details>
      )}
    </article>
  );
}

export default function ReservationsPage() {
  return <Suspense fallback={<p role="status">Consultando sus reservas…</p>}><OwnReservations /></Suspense>;
}

function OwnReservations() {
  const [period, setPeriod] = useState<Period>("upcoming");
  const tabs = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<Reservation>();
  const [moveTarget, setMoveTarget] = useState<Reservation>();
  const trigger = useRef<HTMLButtonElement>(null);
  const [cancellations, setCancellations] = useState<Record<string, CancellationResult>>({});
  const [notice, setNotice] = useState("");
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const { data, error, retry } = useCatalogData<Record<Period, Reservation[]>>("me/reservations");
  const search = useSearchParams();
  const linked = `${search.get("laboratoryId")}-${search.get("reservationId")}`;
  const linkedPeriod = periods.find(({ key }) => data?.[key].some((item) => `${item.laboratoryId}-${item.id}` === linked))?.key;
  const linkedCard = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (linkedPeriod) setPeriod(linkedPeriod);
  }, [linked, linkedPeriod]);
  useEffect(() => {
    if (linkedPeriod === period) linkedCard.current?.focus();
  }, [linked, linkedPeriod, period]);

  function announceRescheduling(result: ReschedulingResult) {
    const outcome = result.status === "pending_approval"
      ? "La nueva franja quedó pendiente de aprobación." : "Su reserva quedó reprogramada.";
    setNotice(result.rescheduleType === "late" ? `${outcome} La reprogramación tardía cuenta como incumplimiento.` : outcome);
    requestAnimationFrame(() => noticeRef.current?.focus());
  }

  useEffect(() => {
    const controller = new AbortController();
    void recoverSavedRescheduling(controller.signal).then((saved) => {
      if (saved && !controller.signal.aborted) {
        announceRescheduling(saved.result);
        retry();
      }
    }).catch(() => { /* A missing result can be retried from the dialog. */ });
    return () => controller.abort();
  }, [retry]);

  function completeCancellation(result: CancellationResult) {
    if (!selected) return;
    const key = `${selected.laboratoryId}-${selected.id}`;
    setCancellations((current) => ({ ...current, [key]: result }));
    setNotice(result.cancellationType === "late"
      ? `Canceló su reserva de ${selected.activityName}. La cancelación fue tardía y cuenta como incumplimiento.`
      : `Canceló su reserva de ${selected.activityName} dentro del plazo.`);
    setSelected(undefined);
    requestAnimationFrame(() => noticeRef.current?.focus());
  }

  function navigateTabs(event: KeyboardEvent<HTMLButtonElement>) {
    let next: Period;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        next = period === "upcoming" ? "past" : "upcoming";
        break;
      case "Home":
        next = "upcoming";
        break;
      case "End":
        next = "past";
        break;
      default:
        return;
    }
    event.preventDefault();
    setPeriod(next);
    tabs.current?.querySelector<HTMLButtonElement>(`#reservation-tab-${next}`)?.focus();
  }

  return (
    <>
      <h1 id="own-reservations-title" tabIndex={-1}>Mis reservas</h1>
      <p className="catalog-muted">Consulte sus reservas y revise los plazos para cancelar o reprogramar sin incumplimiento.</p>
      <div className="reservation-help">
        <details>
          <summary>¿Qué significa cada estado?</summary>
          <dl>{Array.from(statuses, ([key, { label, description }]) => (
            <div key={key}><dt>{label}</dt><dd>{description}</dd></div>
          ))}</dl>
        </details>
        <details>
          <summary>¿Cómo funcionan los plazos?</summary>
          <p>Cada plazo indica hasta cuándo puede hacer un cambio sin incumplimiento. Si cancela después del plazo y antes del inicio de la franja, se registra como cancelación tardía. Una reprogramación fuera del plazo se registra como tardía.</p>
          <p>Use el código de referencia si necesita ayuda con una reserva.</p>
        </details>
      </div>
      <Tricolor />
      <p ref={noticeRef} tabIndex={-1} role="status" className={notice ? "cancellation-success" : "catalog-visually-hidden"}>{notice}</p>
      {data ? (
        <>
          <div ref={tabs} className="reservation-periods" role="tablist" aria-label="Periodo de las reservas">
            {periods.map(({ key, label }) => (
              <button
                key={key} type="button" role="tab" id={`reservation-tab-${key}`}
                aria-selected={key === period} aria-controls={`reservation-panel-${key}`} tabIndex={key === period ? 0 : -1}
                onClick={() => setPeriod(key)} onKeyDown={navigateTabs}
              >
                {label} ({data[key].length})
              </button>
            ))}
          </div>
          {periods.map(({ key, empty }) => (
            <section key={key} role="tabpanel" id={`reservation-panel-${key}`} aria-labelledby={`reservation-tab-${key}`}
              tabIndex={0} hidden={period !== key}
            >
              {data[key].length ? (
                <ul className="own-reservation-list">
                  {data[key].map((reservation) => {
                    const id = `${reservation.laboratoryId}-${reservation.id}`;
                    const cancellation = cancellations[id];
                    const item = cancellation ? { ...reservation, ...cancellation, canCancel: false, canReschedule: false, reviews: [] } : reservation;
                    return (
                      <li key={id} {...(linked === id ? { ref: linkedCard, tabIndex: -1 } : {})}>
                        <ReservationCard reservation={item} period={key} onCancel={(button) => {
                          trigger.current = button;
                          setSelected(item);
                        }} onReschedule={(button) => {
                          trigger.current = button;
                          setMoveTarget(item);
                        }} />
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="catalog-card empty-reservations">
                  <p>{empty}</p>
                  {key === "upcoming" && <Link className="catalog-button secondary" href="/catalog">Consultar el catálogo</Link>}
                </div>
              )}
            </section>
          ))}
        </>
      ) : (
        <QueryFeedback error={error} retry={retry}>Consultando sus reservas…</QueryFeedback>
      )}
      {moveTarget && <ReschedulingDialog reservation={moveTarget} onSuccess={(result) => {
        setMoveTarget(undefined);
        announceRescheduling(result);
        retry();
      }} onClose={(refresh) => {
        setMoveTarget(undefined);
        if (refresh) retry();
        requestAnimationFrame(() => {
          if (trigger.current?.isConnected) trigger.current.focus();
          else document.getElementById("own-reservations-title")?.focus();
        });
      }} />}
      {selected && <CancellationDialog reservation={selected} onSuccess={completeCancellation} onClose={(refresh) => {
        setSelected(undefined);
        if (refresh) {
          retry();
          requestAnimationFrame(() => document.getElementById("own-reservations-title")?.focus());
        } else {
          trigger.current?.focus();
        }
      }} />}
    </>
  );
}
