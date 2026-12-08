"use client";

import { useEffect, useRef, useState } from "react";
import { formatDateTime, formatReservationDate, formatReservationTimeRange } from "../catalog/reservation-dates";
import type { AvailableSlot } from "../catalog/catalog-api";
import { SlotPicker, useSlotWeek } from "../catalog/slot-picker";
type Target = { id: string; laboratoryId: string; activityName: string; startsAt: string; attendees: number | null; responsibleName?: string };
type Cause = "requester" | "laboratory";
type Summary = { timeSlotId: string; startsAt: string; endsAt: string; reviews: string[] };
type Preview = { previous: Pick<AvailableSlot, "startsAt" | "endsAt">; summary: Summary; previewToken: string; rescheduleType: "on_time" | "late" };
export type ReschedulingResult = Summary & {
  id: string; revision: number; status: "confirmed" | "pending_approval"; rescheduleType: Preview["rescheduleType"];
  cancellationDeadline: string; rescheduleDeadline: string;
};
type Operation = { path: string; key: string; timeSlotId: string; previewToken: string; cause?: Cause };

const recoveryKey = "agendalab-rescheduling";
const colombianDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", dateStyle: "short" });
const slotLabel = (slot: Pick<AvailableSlot, "startsAt" | "endsAt">) =>
  `${formatReservationDate(slot.startsAt)} · ${formatReservationTimeRange(slot.startsAt, slot.endsAt)}`;

function savedOperation(administrative: boolean): Operation | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(administrative ? `${recoveryKey}:agenda` : recoveryKey) ?? "null") as Operation | null;
    return value && /^\/api\/laboratories\/\d+\/reservations\/\d+\/reschedulings$/.test(value.path) ? value : null;
  } catch {
    return null;
  }
}

function saveOperation(operation: Operation | null, administrative: boolean) {
  try {
    const key = administrative ? `${recoveryKey}:agenda` : recoveryKey;
    if (operation) sessionStorage.setItem(key, JSON.stringify(operation));
    else sessionStorage.removeItem(key);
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
  const administrative = Boolean(operation.cause);
  if (savedOperation(administrative)?.key === operation.key) saveOperation(null, administrative);
  return result;
}

export async function recoverSavedRescheduling(signal: AbortSignal, administrative = false) {
  const operation = savedOperation(administrative);
  if (!operation) return;
  const result = await recover(operation, signal);
  return { result, laboratoryId: operation.path.split("/")[3] };
}

export function ReschedulingDialog({ reservation, onClose, onSuccess, administrative = false }: {
  reservation: Target;
  onClose: (refresh: boolean) => void;
  onSuccess: (result: ReschedulingResult) => void;
  administrative?: boolean;
}) {
  const path = `/api/laboratories/${reservation.laboratoryId}/reservations/${reservation.id}/reschedulings`;
  const [today] = useState(() => colombianDate.format(new Date()));
  const calendar = useSlotWeek(today);
  const { week, end } = calendar;
  const [availability, setAvailability] = useState<{ slots: AvailableSlot[] }>();
  const [availabilityError, setAvailabilityError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<string>();
  const [preview, setPreview] = useState<Preview>();
  const [error, setError] = useState("");
  const [cause, setCause] = useState<Cause | "">("");
  const [busy, setBusy] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [operation, setOperation] = useState(() => {
    const saved = savedOperation(administrative);
    return saved?.path === path ? saved : undefined;
  });
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const causeInput = useRef<HTMLSelectElement>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    dialog.current?.showModal();
    title.current?.focus();
  }, []);

  const awaitingResult = Boolean(operation);
  useEffect(() => {
    if (awaitingResult) return;
    const controller = new AbortController();
    setLoading(true);
    setAvailability(undefined);
    setAvailabilityError(undefined);
    setError("");
    const query = new URLSearchParams({ from: week, to: end });
    void request<{ slots: AvailableSlot[] }>(`${path}/availability?${query}`,
      "No pudimos consultar las franjas.", { signal: controller.signal }).then((body) => {
      if (!controller.signal.aborted) setAvailability(body);
    }).catch((failure: Error) => {
      if (!controller.signal.aborted) {
        setAvailabilityError(failure.message);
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
    if (administrative && !cause) {
      setError("Seleccione la causa del cambio.");
      causeInput.current?.focus();
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      setPreview(await request<Preview>(`${path}/preview`, "No pudimos revisar la franja.", post({ timeSlotId, cause: cause || undefined })));
      requestAnimationFrame(() => heading.current?.focus());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos revisar la franja.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function finish(result: ReschedulingResult) {
    saveOperation(null, administrative);
    dialog.current?.close();
    onSuccess(result);
  }

  async function confirm() {
    if ((!preview && !operation) || inFlight.current) return;
    const pending = operation ?? {
      path, key: crypto.randomUUID(), timeSlotId: preview!.summary.timeSlotId, previewToken: preview!.previewToken,
      cause: cause || undefined,
    };
    inFlight.current = true;
    setBusy(true);
    setError("");
    saveOperation(pending, administrative);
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
        post({ timeSlotId: pending.timeSlotId, previewToken: pending.previewToken, cause: pending.cause }, pending.key)));
    } catch (failure) {
      if (failure instanceof RequestError && [400, 409].includes(failure.status)) {
        saveOperation(null, administrative);
        setOperation(undefined);
        setPreview(undefined);
        setSelected(undefined);
        if (pending.cause) setCause(pending.cause);
        if (failure.code === "rescheduling_preview_changed") {
          inFlight.current = false;
          if (!operation) await evaluate(pending.timeSlotId);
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

  function retryAvailability() {
    setSelected(undefined);
    setAttempt((count) => count + 1);
  }

  return (
    <dialog ref={dialog} className="reservation-dialog rescheduling-dialog" aria-labelledby="rescheduling-title"
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <h2 id="rescheduling-title" ref={title} tabIndex={-1}>Reprogramar reserva</h2>
      {administrative && <p className="catalog-muted">Responsable: {reservation.responsibleName}</p>}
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
          {administrative && <p>Causa del cambio: {cause === "laboratory" ? "Necesidad del laboratorio" : "Solicitud de la persona responsable"}</p>}
          {preview.rescheduleType === "late" && <p className="reservation-notice">La reprogramación se registrará como tardía y cuenta como incumplimiento.</p>}
          {preview.summary.reviews.length > 0 && <p className="reservation-notice">
            {administrative ? "Al confirmar, se liberará el cupo de la franja actual."
              : "Al confirmar, perderá el cupo de la franja actual."} La nueva franja quedará pendiente de revisión
            ({preview.summary.reviews.map((review) => review === "admin_approval" ? "aprobación del laboratorio" : "aval docente").join(" y ")}).
            Si la solicitud se rechaza o vence, se liberará el nuevo cupo.
          </p>}
          <p>{administrative ? "El código QR de la franja actual dejará de ser válido."
            : "Si tiene un código QR para la franja actual, dejará de ser válido."}</p>
          {administrative && <p>La persona responsable recibirá el nuevo horario en AgendaLab y por correo.</p>}
        </>
      ) : (
        <>
          <p>Franja actual · {formatDateTime(reservation.startsAt)}</p>
          {administrative && <div className="agenda-field rescheduling-cause">
            <label htmlFor="rescheduling-cause">Causa del cambio</label>
            <select id="rescheduling-cause" ref={causeInput} value={cause} required disabled={busy}
              aria-describedby="rescheduling-cause-help" aria-invalid={!cause && Boolean(error) ? true : undefined}
              onChange={(event) => { setCause(event.target.value as Cause | ""); setError(""); }}>
              <option value="">Seleccione una causa</option>
              <option value="requester">Solicitud de la persona responsable</option>
              <option value="laboratory">Necesidad del laboratorio</option>
            </select>
            <p id="rescheduling-cause-help" className="catalog-muted">Los cambios por necesidad del laboratorio no cuentan como tardíos.</p>
          </div>}
          <SlotPicker calendar={calendar} attendees={reservation.attendees ?? 0} data={availability}
            error={availabilityError} loading={loading} retry={retryAvailability}
            selectedSlot={selected} setSelectedSlot={setSelected} disabled={busy}
            continueLabel={busy ? "Revisando la franja…" : "Continuar"} onContinue={(slot) => evaluate(slot.id)} />
          {error && <button type="button" className="catalog-button secondary" disabled={busy}
            onClick={retryAvailability}>Volver a consultar franjas</button>}
        </>
      )}
      <div className="reservation-actions">
        <button type="button" className="catalog-button secondary" aria-disabled={busy} onClick={close}>{operation ? "Cerrar" : "Mantener reserva"}</button>
        {preview && !operation && <button type="button" className="catalog-button secondary" disabled={busy}
          onClick={() => { setPreview(undefined); setError(""); title.current?.focus(); }}>Elegir otra franja</button>}
        {(preview || operation) && (
          <button type="button" className="catalog-button" disabled={busy} onClick={confirm}>
            {busy ? "Consultando el resultado…" : operation ? "Consultar resultado" : "Confirmar reprogramación"}
          </button>
        )}
      </div>
    </dialog>
  );
}
