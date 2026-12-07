"use client";

import { useEffect, useRef, useState } from "react";
import { formatDateTime, formatReservationDate, formatReservationTimeRange } from "../catalog/reservation-dates";

type Slot = { id: string; startsAt: string; endsAt: string };
type Target = { id: string; laboratoryId: string; activityName: string; startsAt: string; attendees: number | null };
type Summary = { timeSlotId: string; startsAt: string; endsAt: string; reviews: string[] };
type Preview = { previous: Pick<Slot, "startsAt" | "endsAt">; summary: Summary; previewToken: string; rescheduleType: "on_time" | "late" };
export type ReschedulingResult = Summary & {
  id: string; revision: number; status: "confirmed" | "pending_approval"; rescheduleType: Preview["rescheduleType"];
  cancellationDeadline: string; rescheduleDeadline: string;
};
type Operation = { path: string; key: string; timeSlotId: string; previewToken: string };

const recoveryKey = "agendalab-rescheduling";
const colombianDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", dateStyle: "short" });
const slotLabel = (slot: Pick<Slot, "startsAt" | "endsAt">) =>
  `${formatReservationDate(slot.startsAt)} · ${formatReservationTimeRange(slot.startsAt, slot.endsAt)}`;

function addDays(value: string, days: number) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function savedOperation(): Operation | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(recoveryKey) ?? "null") as Operation | null;
    return value && /^\/api\/laboratories\/\d+\/reservations\/\d+\/reschedulings$/.test(value.path) ? value : null;
  } catch {
    return null;
  }
}

function saveOperation(operation: Operation | null) {
  try {
    if (operation) sessionStorage.setItem(recoveryKey, JSON.stringify(operation));
    else sessionStorage.removeItem(recoveryKey);
  } catch {
    // The dialog can still retry in memory when browser storage is unavailable.
  }
}

class RequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); }
}

async function request<T>(path: string, fallback: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...init }).catch(() => { throw new Error(fallback); });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = Array.isArray(body?.message) ? body.message.join(" ") : body?.message;
    throw new RequestError(message || fallback, response.status, body?.code);
  }
  if (!body) throw new Error(fallback);
  return body;
}

function post(body: object, key?: string): RequestInit {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (key) headers["Idempotency-Key"] = key;
  return { method: "POST", headers, body: JSON.stringify(body) };
}

async function recover(operation: Operation, signal?: AbortSignal) {
  const result = await request<ReschedulingResult>(`${operation.path}/by-operation/${operation.key}`,
    "No pudimos consultar el resultado del cambio.", { signal });
  if (savedOperation()?.key === operation.key) saveOperation(null);
  return result;
}

export async function recoverSavedRescheduling(signal: AbortSignal) {
  const operation = savedOperation();
  if (!operation) return;
  const result = await recover(operation, signal);
  return { result, laboratoryId: operation.path.split("/")[3] };
}

export function ReschedulingDialog({ reservation, onClose, onSuccess }: {
  reservation: Target;
  onClose: (refresh: boolean) => void;
  onSuccess: (result: ReschedulingResult) => void;
}) {
  const path = `/api/laboratories/${reservation.laboratoryId}/reservations/${reservation.id}/reschedulings`;
  const today = colombianDate.format(new Date());
  const [week, setWeek] = useState(today);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState("");
  const [preview, setPreview] = useState<Preview>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [operation, setOperation] = useState(() => {
    const saved = savedOperation();
    return saved?.path === path ? saved : undefined;
  });
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);
  const lastDay = addDays(week, 6);
  const end = addDays(week, 7);

  useEffect(() => {
    dialog.current?.showModal();
    title.current?.focus();
  }, []);

  const awaitingResult = Boolean(operation);
  useEffect(() => {
    if (awaitingResult) return;
    const controller = new AbortController();
    setLoading(true);
    setSlots([]);
    setError("");
    const query = new URLSearchParams({ from: week, to: end });
    void request<{ slots: Slot[] }>(`${path}/availability?${query}`,
      "No pudimos consultar las franjas.", { signal: controller.signal }).then((body) => {
      if (!controller.signal.aborted) setSlots(body.slots);
    }).catch((failure: Error) => {
      if (!controller.signal.aborted) {
        setError(failure.message);
        setNeedsRefresh(failure instanceof RequestError && [401, 403, 404, 409].includes(failure.status));
      }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [path, week, end, attempt, awaitingResult]);

  function close() {
    if (inFlight.current) return;
    dialog.current?.close();
    onClose(needsRefresh || awaitingResult);
  }

  async function evaluate(timeSlotId: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      setPreview(await request<Preview>(`${path}/preview`, "No pudimos revisar la franja.", post({ timeSlotId })));
      requestAnimationFrame(() => heading.current?.focus());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos revisar la franja.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function finish(result: ReschedulingResult) {
    saveOperation(null);
    dialog.current?.close();
    onSuccess(result);
  }

  async function confirm() {
    if ((!preview && !operation) || inFlight.current) return;
    const pending = operation ?? { path, key: crypto.randomUUID(), timeSlotId: preview!.summary.timeSlotId, previewToken: preview!.previewToken };
    inFlight.current = true;
    setBusy(true);
    setError("");
    saveOperation(pending);
    try {
      if (operation) {
        try {
          finish(await recover(pending));
          return;
        } catch (failure) {
          if (!(failure instanceof RequestError) || failure.status !== 404) throw failure;
        }
      }
      finish(await request<ReschedulingResult>(path, "No pudimos confirmar el cambio.",
        post({ timeSlotId: pending.timeSlotId, previewToken: pending.previewToken }, pending.key)));
    } catch (failure) {
      if (failure instanceof RequestError && [400, 409].includes(failure.status)) {
        saveOperation(null);
        setOperation(undefined);
        setPreview(undefined);
        setSelected("");
        if (failure.code === "rescheduling_preview_changed") {
          inFlight.current = false;
          await evaluate(pending.timeSlotId);
          setError(failure.message);
          return;
        }
        setError(failure.message);
        setNeedsRefresh(true);
      } else {
        setOperation(pending);
        setError("No pudimos comprobar el resultado. Consulte el estado del cambio antes de elegir otra franja.");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function changeWeek(days: number) {
    setWeek(addDays(week, days));
    setSelected("");
  }

  return (
    <dialog ref={dialog} className="reservation-dialog rescheduling-dialog" aria-labelledby="rescheduling-title"
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <h2 id="rescheduling-title" ref={title} tabIndex={-1}>Reprogramar reserva</h2>
      <p>{reservation.activityName} · {reservation.attendees} {reservation.attendees === 1 ? "asistente" : "asistentes"}</p>
      {error && <p className="reservation-error" role="alert">{error}</p>}
      {operation ? (
        <p>Consulte si el cambio quedó registrado.</p>
      ) : preview ? (
        <>
          <h3 ref={heading} tabIndex={-1}>Revise el cambio</h3>
          <dl className="reservation-deadlines">
            <div><dt>Franja actual</dt><dd>{slotLabel(preview.previous)}</dd></div>
            <div><dt>Nueva franja</dt><dd>{slotLabel(preview.summary)}</dd></div>
          </dl>
          {preview.rescheduleType === "late" && <p className="reservation-notice">La reprogramación se registrará como tardía y cuenta como incumplimiento.</p>}
          {preview.summary.reviews.length > 0 && <p className="reservation-notice">
            Al confirmar, perderá el cupo de la franja actual. La nueva franja quedará pendiente de revisión
            ({preview.summary.reviews.map((review) => review === "admin_approval" ? "aprobación del laboratorio" : "aval docente").join(" y ")}).
            Si la solicitud se rechaza o vence, se liberará el nuevo cupo.
          </p>}
          <p>Si tiene un código QR para la franja actual, dejará de ser válido.</p>
        </>
      ) : (
        <>
          <p>Franja actual · {formatDateTime(reservation.startsAt)}</p>
          <div className="reservation-actions">
            <button type="button" className="catalog-button secondary" disabled={week === today || busy} onClick={() => changeWeek(-7)}>Semana anterior</button>
            <button type="button" className="catalog-button secondary" disabled={busy} onClick={() => changeWeek(7)}>Semana siguiente</button>
          </div>
          <p role="status">{formatReservationDate(`${week}T12:00:00-05:00`)} a {formatReservationDate(`${lastDay}T12:00:00-05:00`)}</p>
          {loading && <p role="status">Consultando franjas disponibles…</p>}
          {!loading && slots.length === 0 && !error && <p>No hay franjas disponibles en estas fechas.</p>}
          {!!slots.length && (
            <fieldset className="rescheduling-slots">
              <legend>Franjas disponibles</legend>
              {slots.map((slot) => <label key={slot.id}>
                <input type="radio" name="rescheduling-slot" value={slot.id} checked={selected === slot.id}
                  disabled={busy} onChange={() => setSelected(slot.id)} />
                {slotLabel(slot)}
              </label>)}
            </fieldset>
          )}
          {error && <button type="button" className="catalog-button secondary" onClick={() => {
            setSelected(""); setAttempt((count) => count + 1);
          }}>Volver a consultar franjas</button>}
        </>
      )}
      <div className="reservation-actions">
        <button type="button" className="catalog-button secondary" aria-disabled={busy} onClick={close}>{operation ? "Cerrar" : "Mantener reserva"}</button>
        {preview && !operation && <button type="button" className="catalog-button secondary" disabled={busy}
          onClick={() => { setPreview(undefined); setError(""); title.current?.focus(); }}>Elegir otra franja</button>}
        {preview || operation ? (
          <button type="button" className="catalog-button" disabled={busy} onClick={confirm}>
            {busy ? "Consultando el resultado…" : operation ? "Consultar resultado" : "Confirmar reprogramación"}
          </button>
        ) : <button type="button" className="catalog-button" disabled={!selected || loading || busy}
          onClick={() => evaluate(selected)}>{busy ? "Revisando la franja…" : "Continuar"}</button>}
      </div>
    </dialog>
  );
}
