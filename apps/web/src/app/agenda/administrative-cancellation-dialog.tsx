"use client";

import { useEffect, useRef, useState } from "react";
import { formatReservationDate, formatReservationTimeRange } from "../catalog/reservation-dates";

type Reservation = {
  id: string; laboratoryId: string; revision: number; activityName: string;
  responsibleName: string; startsAt: string; endsAt: string; training?: boolean;
};

export function AdministrativeCancellationDialog({ reservation, onClose, onSuccess }: {
  reservation: Reservation;
  onClose: (refresh: boolean) => void;
  onSuccess: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const reasonInput = useRef<HTMLTextAreaElement>(null);
  const inFlight = useRef(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [uncertain, setUncertain] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
    heading.current?.focus();
  }, []);

  function close() {
    if (inFlight.current) return;
    dialog.current?.close();
    onClose(stale || uncertain);
  }

  async function cancel() {
    if (inFlight.current || stale) return;
    if (!reason.trim()) {
      setReasonError("Escriba el motivo de la cancelación.");
      reasonInput.current?.focus();
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setFailure("");
    try {
      const response = await fetch(`/api/laboratories/${reservation.laboratoryId}/reservations/${reservation.id}/administrative-cancellations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedRevision: reservation.revision, reason: reason.trim() }),
      });
      const result = await response.json();
      if (response.ok && result.status === "cancelled_by_lab") {
        dialog.current?.close();
        onSuccess();
        return;
      }
      if (response.ok || response.status >= 500) throw new Error();
      setStale([401, 403, 404, 409].includes(response.status));
      setUncertain(false);
      setFailure(Array.isArray(result.message) ? result.message.join(" ") :
        result.message || "No pudimos cancelar la reserva. Inténtelo de nuevo.");
    } catch {
      setUncertain(true);
      setFailure("No pudimos comprobar el resultado. Intente confirmar de nuevo.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="reservation-dialog" aria-labelledby="administrative-cancellation-title"
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <h2 id="administrative-cancellation-title" ref={heading} tabIndex={-1}>¿Cancelar esta reserva?</h2>
      <p>{reservation.activityName} · {reservation.responsibleName}</p>
      <p>{formatReservationDate(reservation.startsAt)} · {formatReservationTimeRange(reservation.startsAt, reservation.endsAt)}</p>
      <form noValidate onSubmit={(event) => { event.preventDefault(); void cancel(); }}>
        <div className="agenda-field">
          {reservation.training && <p>Al cancelar esta capacitación, también se cancelarán las prácticas vinculadas.</p>}
          <label htmlFor="administrative-cancellation-reason">Motivo de la cancelación</label>
          <textarea id="administrative-cancellation-reason" ref={reasonInput} rows={4} maxLength={500} required
            value={reason} readOnly={busy || uncertain || stale} aria-invalid={Boolean(reasonError)}
            aria-describedby={reasonError ? "cancellation-reason-help cancellation-reason-error" : "cancellation-reason-help"}
            onChange={(event) => { setReason(event.target.value); setReasonError(""); }} />
          <p id="cancellation-reason-help" className="catalog-muted">La persona responsable recibirá el motivo en AgendaLab y por correo.</p>
          {reasonError && <p id="cancellation-reason-error" className="form-error" role="alert">{reasonError}</p>}
        </div>
        {failure && <p className="reservation-error" role="alert">{failure}</p>}
        <div className="reservation-actions">
          <button type="button" className="catalog-button secondary" disabled={busy} onClick={close}>
            {stale || uncertain ? "Volver a la agenda" : "Mantener reserva"}
          </button>
          {!stale && <button type="submit" className="catalog-button" disabled={busy}>
            {busy ? "Cancelando…" : uncertain ? "Confirmar de nuevo" : "Sí, cancelar reserva"}
          </button>}
        </div>
      </form>
    </dialog>
  );
}
