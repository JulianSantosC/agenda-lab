"use client";

import { useEffect, useRef, useState } from "react";
import { formatDateTime, formatReservationDate, formatReservationTimeRange } from "../catalog/reservation-dates";

export type CancellationType = "on_time" | "late";

export interface CancellationResult {
  status: "cancelled_by_user";
  cancellationType: CancellationType;
  cancelledAt: string;
}

interface CancellationPreview {
  revision?: number;
  cancellationType: CancellationType;
  cancellationDeadline: string;
  training?: boolean;
}

interface CancellationTarget {
  id: string;
  revision?: number;
  laboratoryId: string;
  activityName: string;
  startsAt: string;
  endsAt: string;
  attendees: number | null;
}

export function CancellationDialog({ reservation, onClose, onSuccess }: {
  reservation: CancellationTarget;
  onClose: (refresh: boolean) => void;
  onSuccess: (result: CancellationResult) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);
  const attempted = useRef(false);
  const [preview, setPreview] = useState<CancellationPreview>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [sending, setSending] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const path = `/api/laboratories/${reservation.laboratoryId}/reservations/${reservation.id}/cancellations`;

  useEffect(() => {
    dialog.current?.showModal();
    keep.current?.focus();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let deadlineTimer: ReturnType<typeof setTimeout>;
    async function loadPreview() {
      try {
        const response = await fetch(`${path}/preview`, { cache: "no-store", signal: controller.signal });
        const body = await response.json();
        if (controller.signal.aborted || attempted.current) return;
        if (!response.ok) {
          setPreview(undefined);
          setUnavailable([401, 403, 404, 409].includes(response.status));
          setError(body.message ?? "No pudimos consultar el plazo de cancelación. Inténtelo de nuevo.");
          return;
        }
        if (reservation.revision !== undefined && body.revision !== reservation.revision) {
          setUnavailable(true);
          setError("La reserva cambió de franja. Revise el horario antes de cancelar.");
          return;
        }
        setPreview(body);
        const remaining = Date.parse(body.cancellationDeadline) - Date.now();
        if (body.cancellationType === "on_time" && remaining >= 0 && remaining < 2_147_483_647) {
          deadlineTimer = setTimeout(() => { if (!attempted.current) void loadPreview(); }, remaining + 1);
        }
      } catch {
        if (!controller.signal.aborted && !attempted.current) {
          setPreview(undefined);
          setError("No pudimos consultar el plazo de cancelación. Inténtelo de nuevo.");
        }
      }
    }
    void loadPreview();
    return () => { controller.abort(); clearTimeout(deadlineTimer); };
  }, [path, attempt, reservation.revision]);

  async function confirm() {
    if (!preview || inFlight.current) return;
    inFlight.current = true;
    attempted.current = true;
    setSending(true);
    setError("");
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedCancellationType: preview.cancellationType, expectedRevision: reservation.revision ?? preview.revision }),
      });
      const body = await response.json();
      if (response.ok) {
        dialog.current?.close();
        onSuccess(body);
        return;
      }
      if (response.status === 409 && body.code === "cancellation_type_changed") {
        setPreview(body);
        keep.current?.focus();
      } else if (response.status < 500) {
        setUnavailable(true);
      }
      setError(body.message ?? "No pudimos confirmar la cancelación. Inténtelo de nuevo.");
    } catch {
      setError("No pudimos comprobar el resultado. Intente confirmar de nuevo.");
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  function close() {
    dialog.current?.close();
    onClose(unavailable);
  }

  const late = preview?.cancellationType === "late";
  return (
    <dialog ref={dialog} className="reservation-dialog cancellation-dialog" aria-labelledby="cancellation-title"
      onCancel={(event) => { event.preventDefault(); if (!inFlight.current) close(); }}>
      <h2 id="cancellation-title">¿Cancelar su reserva?</h2>
      <p>{reservation.activityName} · {formatReservationDate(reservation.startsAt)} · {formatReservationTimeRange(reservation.startsAt, reservation.endsAt)}
        {reservation.attendees !== null && <> · {reservation.attendees} {reservation.attendees === 1 ? "asistente" : "asistentes"}</>}
      </p>
      {preview ? (
        <div className={`reservation-notice cancellation-notice${late ? "" : " cancellation-on-time"}`} role="status">
          {late && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/availability/deadline-warning.svg" alt="" width="24" height="24" />
          )}
          <div>
            <strong>{late ? "Se registrará como cancelación tardía" : "Cancelación oportuna"}</strong>
            <p>{late ? "El plazo venció el " : "Puede cancelar sin incumplimiento hasta el "}
              <time dateTime={preview.cancellationDeadline}>{formatDateTime(preview.cancellationDeadline)}</time>
            </p>
            {preview.training && <p>Si cancela esta capacitación, también se cancelarán las prácticas vinculadas.</p>}
            <p>{late ? "Esta cancelación cuenta como incumplimiento." : "El cupo quedará disponible para otros estudiantes."}</p>
          </div>
        </div>
      ) : !error && <p role="status">Consultando el plazo de cancelación…</p>}
      {error && <p className="reservation-error" role="alert">{error}</p>}
      <div className="reservation-actions cancellation-actions">
        <button ref={keep} type="button" className="catalog-button secondary" aria-disabled={sending}
          onClick={() => { if (!inFlight.current) close(); }}>{unavailable ? "Cerrar" : "Mantener reserva"}</button>
        {preview && !unavailable && <button type="button" className="catalog-button" aria-disabled={sending}
          onClick={confirm}>{sending ? "Cancelando…" : late ? "Cancelar de todos modos" : "Sí, cancelar reserva"}</button>}
        {!preview && error && !unavailable && <button type="button" className="catalog-button"
          onClick={() => { setError(""); setAttempt(attempt + 1); }}>Reintentar consulta</button>}
      </div>
    </dialog>
  );
}
