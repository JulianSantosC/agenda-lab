"use client";

import { useEffect, useRef, useState } from "react";
import { formatReservationDate, formatReservationTimeRange } from "../catalog/reservation-dates";

export interface NoShowCandidate {
  id: string;
  revision: number;
  laboratoryId: string;
  activityName: string;
  responsibleName: string;
  startsAt: string;
  endsAt: string;
  actualAttendees: number | null;
}

export function NoShowDialog({ reservation, onClose, onSuccess }: {
  reservation: NoShowCandidate;
  onClose: (refresh: boolean) => void;
  onSuccess: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const sending = useRef(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(false);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    heading.current?.focus();
  }, []);

  function close() {
    if (sending.current) return;
    dialog.current?.close();
    onClose(refresh);
  }

  async function submit() {
    if (!checked || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/laboratories/${reservation.laboratoryId}/reservations/${reservation.id}/no-show-confirmations`,
        {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedRevision: reservation.revision, expectedActualAttendees: reservation.actualAttendees, attendanceChecked: true,
          }),
        },
      );
      const result = await response.json();
      if (response.ok && result.id === reservation.id && result.status === "no_show") {
        dialog.current?.close();
        onSuccess();
        return;
      }
      if (response.status === 409) setRefresh(true);
      if (response.ok || response.status >= 500) throw new Error();
      setError(Array.isArray(result.message) ? result.message.join(" ") : result.message || "No se pudo confirmar la inasistencia.");
    } catch {
      setRefresh(true);
      setError("No pudimos comprobar el resultado. Intente confirmar de nuevo.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="reservation-dialog practice-attendance-dialog" aria-labelledby="no-show-title"
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <h2 ref={heading} tabIndex={-1} id="no-show-title">Confirmar inasistencia</h2>
      <p>{reservation.activityName} · {reservation.responsibleName}</p>
      <p>{formatReservationDate(reservation.startsAt)} · {formatReservationTimeRange(reservation.startsAt, reservation.endsAt)}</p>
      <p className="catalog-alert warning deadline-notice">Asistentes registrados: {reservation.actualAttendees ?? "Sin registro"}.
        La inasistencia confirmada cuenta como un incumplimiento.</p>
      <form aria-busy={busy} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <label className="no-show-check">
          <input type="checkbox" required checked={checked} disabled={busy} onChange={(event) => setChecked(event.target.checked)} />
          <span>Verifiqué los registros de asistencia y el respaldo manual, y confirmé que ninguna persona de esta reserva asistió.</span>
        </label>
        {error && <p role="alert" className="reservation-error">{error}</p>}
        <div className="reservation-actions">
          <button type="button" className="catalog-button secondary" onClick={close} disabled={busy}>Volver a la agenda</button>
          <button type="submit" className="catalog-button" disabled={busy || !checked}>
            {busy ? "Confirmando…" : "Confirmar inasistencia"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
