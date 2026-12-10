"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { type Activity, type AvailableSlot, type WaitlistType, waitlistReasons } from "./catalog-api";
import { Breadcrumbs, FollowUpBookingNotice, QueryFeedback, Tricolor } from "./catalog-parts";
import { useCatalogData } from "./use-catalog-data";
import { formatDateTime, formatReservationDate, formatReservationTimeRange } from "./reservation-dates";

type Review = "admin_approval" | "instructor_endorsement";
type Summary = {
  activityId: string; timeSlotId: string; attendees: number; activityName: string; laboratoryName: string;
  courseGroup?: string | null;
  startsAt: string; endsAt: string; cancellationDeadline: string; rescheduleDeadline: string; reviews: Review[];
  requiresFollowUpReview?: boolean;
  trainingSlotId?: string;
  trainingPending?: boolean;
};
type Receipt = Summary & { reference: string; status: string; approvalExpiresAt: string | null; outcomeReason?: string | null };
type Operation = { key: string; summary: Summary };

const reviewNames: Record<Review, string> = {
  admin_approval: "Aprobación del administrador del laboratorio",
  instructor_endorsement: "Aval de su docente o monitor",
};

class ReservationError extends Error {
  constructor(readonly status: number, message: string, readonly code?: string, readonly waitlistType?: WaitlistType) {
    super(message);
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...options });
  if (response.ok) return response.json();
  const { message, code, waitlistType } = await response.json().catch(() => ({}));
  throw new ReservationError(response.status, Array.isArray(message) ? message.join(" ") :
    typeof message === "string" ? message : "No pudimos consultar AgendaLab. Inténtelo de nuevo.", code,
    code === "waitlist_available" && Object.hasOwn(waitlistReasons, waitlistType) ? waitlistType : undefined);
}

function post(body: Pick<Summary, "activityId" | "timeSlotId" | "attendees" | "courseGroup" | "trainingSlotId">, key?: string): RequestInit {
  const { activityId, timeSlotId, attendees, courseGroup, trainingSlotId } = body;
  return {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(key ? { "Idempotency-Key": key } : {}) },
    body: JSON.stringify({ activityId, timeSlotId, attendees, ...(courseGroup && { courseGroup }), ...(trainingSlotId && { trainingSlotId }) }),
  };
}

function Details({ summary }: {
  summary: Pick<Summary, "activityName" | "laboratoryName" | "startsAt" | "endsAt" | "attendees" | "courseGroup">;
}) {
  return (
    <dl className="reservation-details">
      <div><dt>Actividad</dt><dd>{summary.activityName}</dd></div>
      {summary.courseGroup && <div><dt>Curso o grupo</dt><dd>{summary.courseGroup}</dd></div>}
      <div><dt>Laboratorio</dt><dd>{summary.laboratoryName}</dd></div>
      <div><dt>Fecha</dt><dd>{formatReservationDate(summary.startsAt)}</dd></div>
      <div><dt>Hora</dt><dd>{formatReservationTimeRange(summary.startsAt, summary.endsAt)}</dd></div>
      <div><dt>Asistentes</dt><dd>{summary.attendees}</dd></div>
    </dl>
  );
}

export function ReservationFlow({ activity, slot, initialAttendees, onBack, onActiveChange, onWaitlist }: {
  activity: Activity; slot?: AvailableSlot; initialAttendees: number;
  onBack: (updatedAttendees?: number, refresh?: boolean) => void; onActiveChange: (active: boolean) => void;
  onWaitlist: (slot: AvailableSlot, attendees: number) => void;
}) {
  const endpoint = `/api/laboratories/${activity.laboratoryId}/reservations`;
  const groupBooking = activity.bookingForGroup === true;
  const storageKey = `agendalab:reservation:${activity.laboratoryId}:${activity.id}${groupBooking ? ":group" : ""}`;
  const [draft, setDraft] = useState(String(initialAttendees));
  const [trainingChoice, setTrainingChoice] = useState<{ practice: string; training: string }>();
  const requiresTraining = activity.requiresTraining && !groupBooking;
  const options = useCatalogData<{ existing: boolean; slots: Pick<AvailableSlot, "id" | "startsAt" | "endsAt">[] }>(
    requiresTraining && slot ? `laboratories/${activity.laboratoryId}/reservations/eligible-training?activityId=${activity.id}&timeSlotId=${slot.id}` : null,
  );
  const selectedTraining = options.data?.slots.find((option) => trainingChoice?.practice === slot?.id && option.id === trainingChoice?.training);
  const trainingReady = !requiresTraining || options.data?.existing || Boolean(selectedTraining);
  const [course, setCourse] = useState("");
  const [courseError, setCourseError] = useState("");
  const [error, setError] = useState("");
  const [bookingError, setBookingError] = useState<ReservationError>();
  const [attendeeError, setAttendeeError] = useState("");
  const [operation, setOperation] = useState<Operation>();
  const [receipt, setReceipt] = useState<Receipt>();
  const [summary, setSummary] = useState<Summary>();
  const [busy, setBusy] = useState(false);
  const [recovered, setRecovered] = useState(false);
  const inFlight = useRef(false);
  const modal = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const courseInput = useRef<HTMLInputElement>(null);
  const active = Boolean(slot || receipt || operation || error);

  useEffect(() => { onActiveChange(active); }, [active, onActiveChange]);
  useEffect(() => { if (slot) setDraft(String(initialAttendees)); }, [slot, initialAttendees]);

  useEffect(() => {
    const stored = sessionStorage.getItem(storageKey);
    if (!stored) return;
    let saved: Operation;
    try { saved = JSON.parse(stored) as Operation; } catch { return; }
    setOperation(saved);
    setBusy(true);
    const controller = new AbortController();
    void request<Receipt>(`${endpoint}/by-operation/${saved.key}`, { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setReceipt(data); },
      (failure) => {
        if (controller.signal.aborted) return;
        if (failure instanceof ReservationError && failure.status === 404) setRecovered(true);
        else setError("No pudimos recuperar el resultado. Vuelva a consultar antes de hacer otra reserva.");
      },
    ).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [endpoint, storageKey]);

  useEffect(() => { if (slot || receipt || operation) heading.current?.focus(); }, [slot, receipt, operation]);
  useEffect(() => { if (summary) modal.current?.showModal(); }, [summary]);

  function clearOperation() {
    sessionStorage.removeItem(storageKey);
    setOperation(undefined);
    setReceipt(undefined);
    setRecovered(false);
  }

  async function evaluate() {
    if (!slot || inFlight.current || !trainingReady) return;
    const attendees = Number(draft);
    if (groupBooking && !course.trim()) {
      setCourseError("Ingrese el curso o grupo.");
      courseInput.current?.focus();
      return;
    }
    if (!/^\d+$/.test(draft) || attendees < activity.minAttendees || attendees > activity.maxAttendees) {
      setAttendeeError(`Ingrese un número entero entre ${activity.minAttendees} y ${activity.maxAttendees} asistentes.`);
      input.current?.focus();
      return;
    }
    inFlight.current = true;
    setError("");
    setBookingError(undefined);
    setBusy(true);
    try {
      setSummary(await request<Summary>(`${endpoint}/evaluations`, post({
        activityId: activity.id, timeSlotId: slot.id, attendees, courseGroup: groupBooking ? course.trim() : undefined,
        trainingSlotId: selectedTraining?.id,
      })));
    } catch (failure) {
      if (!groupBooking && failure instanceof ReservationError && failure.waitlistType) {
        onWaitlist({ ...slot, waitlistType: failure.waitlistType }, attendees);
      } else {
        if (failure instanceof ReservationError) setBookingError(failure);
        setError(failure instanceof ReservationError ? failure.message : "No pudimos revisar la reserva. Inténtelo de nuevo.");
      }
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  async function submit(saved: Operation) {
    if (inFlight.current) return;
    inFlight.current = true;
    setError("");
    setBookingError(undefined);
    setBusy(true);
    setRecovered(false);
    setOperation(saved);
    sessionStorage.setItem(storageKey, JSON.stringify(saved));
    modal.current?.close();
    try {
      setReceipt(await request<Receipt>(endpoint, post(saved.summary, saved.key)));
    } catch (failure) {
      if (failure instanceof ReservationError && [400, 404, 409].includes(failure.status)) {
        clearOperation();
        if (!groupBooking && failure.waitlistType) {
          const { timeSlotId: id, startsAt, endsAt, attendees } = saved.summary;
          onWaitlist({ id, startsAt, endsAt, availableAttendees: 0, waitlistType: failure.waitlistType }, attendees);
        } else {
          setBookingError(failure);
          setError(failure.message);
        }
      } else {
        setError("Todavía estamos sin confirmación. Consulte el resultado antes de enviar otra reserva.");
      }
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  async function recover(saved: Operation) {
    if (inFlight.current) return;
    inFlight.current = true;
    setError("");
    setBusy(true);
    try {
      setReceipt(await request<Receipt>(`${endpoint}/by-operation/${saved.key}`));
    } catch (failure) {
      if (failure instanceof ReservationError && failure.status === 404) setRecovered(true);
      else setError("No pudimos recuperar el resultado. Vuelva a consultar.");
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  if (!active) return null;
  const pending = receipt?.status === "pending_approval";
  const confirmed = receipt?.status === "confirmed";
  const bookingErrorLink = bookingError?.code === "daily_reservation_limit" || bookingError?.code === "active_waitlist_entry"
    ? { href: "/reservations", label: "Ir a Mis reservas" }
    : bookingError?.code === "activity_inactive" || bookingError?.code === "training_required"
      ? { href: "/catalog", label: "Ver otras actividades" } : undefined;
  const titles: Record<string, string> = {
    expired: "Solicitud cancelada por vencimiento", rejected: "Solicitud rechazada",
    cancelled_by_user: "Reserva cancelada", cancelled_by_lab: "Reserva cancelada",
    in_progress: "Reserva en curso", completed: "Reserva finalizada", no_show: "Reserva finalizada",
  };
  return (
    <section className="reservation-flow" aria-labelledby="reservation-heading">
      <Breadcrumbs activity={activity} availability current={receipt ? "Resultado" : "Confirmar"} />
      <h1 id="reservation-heading" tabIndex={-1} ref={heading}>
        {receipt ? confirmed ? "Reserva confirmada" : pending ? "Solicitud enviada" : titles[receipt.status] ?? "Estado de su reserva" :
          operation ? "Compruebe el resultado de su solicitud" : groupBooking ? "Reserve para su grupo" : "Confirme su reserva"}
      </h1>
      <Tricolor />
      {error && <p className="reservation-error" role="alert">{error}</p>}
      {bookingErrorLink && <Link className="catalog-button secondary" href={bookingErrorLink.href}>{bookingErrorLink.label}</Link>}
      {busy && <p role="status">{operation ? "Consultando el resultado de su solicitud…" : "Revisando la franja…"}</p>}
      {receipt ? (
        <article className="catalog-card reservation-receipt">
          <p>Código de referencia <strong className="reservation-reference">{receipt.reference}</strong></p>
          <p className="catalog-muted">Use esta referencia si necesita ayuda con la reserva.</p>
          {pending && <div className="reservation-notice">
            <strong>Pendiente de aprobación</strong>
            <p>Esto aún no es una reserva confirmada.</p>
            {receipt.trainingPending && <p>La práctica está pendiente de la aprobación de la capacitación. Consulte las dos solicitudes en Mis reservas.</p>}
            {receipt.approvalExpiresAt && <p>La solicitud vence el {formatDateTime(receipt.approvalExpiresAt)}</p>}
            <ul>{receipt.reviews.map((review) => <li key={review}>{reviewNames[review]}</li>)}</ul>
          </div>}
          <Details summary={receipt} />
          {receipt.outcomeReason && <p>Motivo: {receipt.outcomeReason}</p>}
          <div className="reservation-actions">
            <Link className="catalog-button secondary" href="/catalog" onClick={clearOperation}>Volver al catálogo</Link>
            <Link className="catalog-button" href={groupBooking ? "/practices" : "/reservations"} onClick={clearOperation}>
              {groupBooking ? "Ir a Mis prácticas" : "Ir a mis reservas"}
            </Link>
          </div>
        </article>
      ) : operation ? (
        <article className="catalog-card reservation-receipt">
          <Details summary={operation.summary} />
          {recovered ? <>
            <p>El servidor todavía no muestra una reserva para esta operación.</p>
            <button className="catalog-button" disabled={busy} onClick={() => void submit(operation)}>Reenviar la misma solicitud</button>
          </> : <button className="catalog-button" disabled={busy} onClick={() => void recover(operation)}>Consultar resultado</button>}
        </article>
      ) : slot ? (
        <form className="reservation-grid" noValidate onSubmit={(event) => { event.preventDefault(); void evaluate(); }}>
          <div className="catalog-card reservation-card">
            {groupBooking && <div className="reservation-course">
              <label htmlFor="reservation-course"><strong>Curso o grupo</strong></label>
              <input id="reservation-course" ref={courseInput} required maxLength={160} value={course}
                aria-invalid={Boolean(courseError)} aria-describedby={courseError ? "reservation-course-error" : undefined}
                onChange={(event) => { setCourse(event.target.value); setCourseError(""); }} />
              {courseError && <p className="form-error" id="reservation-course-error" role="alert">{courseError}</p>}
            </div>}
            {activity.isTraining ? <p>Esta solicitud es para un cupo individual.</p> : <>
            <label htmlFor="reservation-attendees"><strong>{groupBooking ? "Número de estudiantes del grupo" : "Número de asistentes (incluido usted)"}</strong></label>
            <div className="attendee-stepper">
              <button type="button" aria-label="Disminuir el número de asistentes" disabled={Number(draft) <= activity.minAttendees}
                onClick={() => { setDraft(String(Math.max(activity.minAttendees, Number(draft) - 1))); setAttendeeError(""); }}>−</button>
              <input id="reservation-attendees" ref={input} type="number" inputMode="numeric" required
                min={activity.minAttendees} max={activity.maxAttendees} value={draft}
                aria-invalid={attendeeError ? true : undefined}
                aria-describedby={attendeeError ? "reservation-attendee-help reservation-attendee-error" : "reservation-attendee-help"}
                onChange={(event) => { setDraft(event.target.value); setAttendeeError(""); }} />
              <button type="button" aria-label="Aumentar el número de asistentes" disabled={Number(draft) >= activity.maxAttendees}
                onClick={() => { setDraft(String(Math.min(activity.maxAttendees, Number(draft) + 1))); setAttendeeError(""); }}>+</button>
            </div>
            <p className="catalog-muted" id="reservation-attendee-help">
              Ingrese entre {activity.minAttendees} y {activity.maxAttendees}. Cada cupo es para una persona.
            </p>
            {attendeeError && <p className="form-error" id="reservation-attendee-error" role="alert">{attendeeError}</p>}
            </>}
            {requiresTraining && <fieldset className="training-fields">
              <legend>Capacitación previa</legend>
              {!options.data ? <QueryFeedback error={options.error} retry={options.retry}>Consultando capacitaciones disponibles…</QueryFeedback> :
                options.data.existing ? <p>Usaremos su capacitación registrada para esta práctica.</p> :
                options.data.slots.length ? <>
                  <label htmlFor="reservation-training">Franja de capacitación</label>
                  <select id="reservation-training" required value={selectedTraining?.id ?? ""} onChange={(event) =>
                    setTrainingChoice({ practice: slot.id, training: event.target.value })}>
                    <option value="">Seleccione una franja</option>
                    {options.data.slots.map((option) => <option key={option.id} value={option.id}>
                      {formatReservationDate(option.startsAt)} · {formatReservationTimeRange(option.startsAt, option.endsAt)}
                    </option>)}
                  </select>
                  <p>La capacitación ocupa un cupo y cuenta como una reserva adicional. El laboratorio debe aprobarla.</p>
                </> : <p>No hay una capacitación disponible antes de esta práctica. Puede escoger otra franja de práctica.</p>}
            </fieldset>}
          </div>
          <div className="catalog-card reservation-card">
            <h2>Resumen</h2>
            <Details summary={{
              attendees: Number(draft), courseGroup: groupBooking ? course.trim() : undefined,
              activityName: activity.name, laboratoryName: activity.laboratoryName, startsAt: slot.startsAt, endsAt: slot.endsAt,
            }} />
            <button ref={trigger} className="catalog-button" type="submit" disabled={busy || !trainingReady || (groupBooking && activity.requiresTraining)}>Confirmar reserva</button>
            <button className="catalog-button secondary" type="button" onClick={() => {
              const count = Number(draft);
              const refresh = bookingError?.status === 409 || bookingError?.status === 404;
              setError(""); setAttendeeError("");
              setBookingError(undefined);
              onBack(/^\d+$/.test(draft) && count >= activity.minAttendees && count <= activity.maxAttendees ? count : undefined, refresh);
            }}>Cambiar franja</button>
          </div>
        </form>
      ) : <button className="catalog-button secondary" type="button" onClick={() => {
        setError(""); setBookingError(undefined); onBack(undefined, true);
      }}>Volver a las franjas</button>}
      {summary && (
        <dialog ref={modal} className="reservation-dialog" aria-labelledby="confirm-reservation-title"
          onClose={() => { setSummary(undefined); trigger.current?.focus(); }}>
          <h2 id="confirm-reservation-title">¿Confirma esta reserva?</h2>
          <Details summary={summary} />
          <p>Cancelar sin incumplimiento hasta el {formatDateTime(summary.cancellationDeadline)}</p>
          {!groupBooking && !requiresTraining && !activity.isTraining && <p>Reprogramar sin incumplimiento hasta el {formatDateTime(summary.rescheduleDeadline)}</p>}
          {summary.requiresFollowUpReview && <FollowUpBookingNotice />}
          {summary.trainingPending && <p>La práctica quedará pendiente de la capacitación{selectedTraining ? ` del ${formatDateTime(selectedTraining.startsAt)}` : ""}.</p>}
          {summary.reviews.length ? <ul>{summary.reviews.map((review) => <li key={review}>{reviewNames[review]}</li>)}</ul> :
            !summary.trainingPending && <p>Confirmación inmediata si la franja sigue disponible.</p>}
          <div className="reservation-actions">
            <button className="catalog-button secondary" autoFocus type="button" onClick={() => modal.current?.close()}>Volver y editar</button>
            <button className="catalog-button" type="button" onClick={() => void submit({ key: crypto.randomUUID(), summary })}>
              {summary.reviews.length || summary.trainingPending ? "Sí, enviar solicitud" : "Sí, confirmar reserva"}
            </button>
          </div>
        </dialog>
      )}
    </section>
  );
}
