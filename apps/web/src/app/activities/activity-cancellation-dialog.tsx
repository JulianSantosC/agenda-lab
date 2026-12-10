"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { mutateCatalogData } from "../catalog/catalog-api";
import { QueryFeedback } from "../catalog/catalog-parts";
import { formatDateTime } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";

type Preview = {
  status: "confirmation_required";
  confirmation: string;
  affected: { id: string; reference: string | null; startsAt: string; activityName: string }[];
};
type Result = Preview | { status: "cancelled"; cancelledCount: number };

export function ActivityCancellationDialog({ path, name, onClose, onCancelled }: {
  path: string;
  name: string;
  onClose: () => void;
  onCancelled: (count: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const query = useCatalogData<Result>(`${path}/cancellation-impact`);
  const [updatedPreview, setUpdatedPreview] = useState<Preview>();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = updatedPreview ?? (query.data?.status === "confirmation_required" ? query.data : undefined);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    heading.current?.focus();
    return () => element?.close();
  }, []);

  function close() {
    if (busy) return;
    dialog.current?.close();
    onClose();
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview || busy) return;
    if (!reason.trim()) {
      setError("Ingrese el motivo de la cancelación.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await mutateCatalogData<Result>(`${path}/cancellations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim(), confirmation: preview.confirmation }),
      });
      if (result.status === "cancelled") {
        dialog.current?.close();
        onCancelled(result.cancelledCount);
      } else {
        setUpdatedPreview(result);
        setError("Las reservas o la actividad cambiaron. Revise la lista y confirme nuevamente.");
        heading.current?.focus();
      }
    } catch (cause) {
      setError(cause instanceof Error && cause.name !== "TypeError" ? cause.message
        : "No se pudo confirmar la cancelación. Inténtelo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return <dialog className="reservation-dialog" ref={dialog} aria-labelledby="activity-cancellation-title"
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <h2 id="activity-cancellation-title" ref={heading} tabIndex={-1}>Cancelar «{name}»</h2>
    <p>La actividad se retirará del catálogo de forma definitiva. Para volver a ofrecerla deberá crear una actividad nueva.</p>
    {preview ? <form onSubmit={confirm}>
      <h3>Reservas futuras afectadas ({preview.affected.length})</h3>
      {preview.affected.length ? <>
        <p>Estas reservas quedarán como «Cancelada por el laboratorio», sin generar incumplimientos.</p>
        <ul>{preview.affected.map(({ id, reference, startsAt, activityName }) => <li key={id}>
          {reference ?? `Reserva ${id}`} · {activityName} · {formatDateTime(startsAt)}
        </li>)}</ul>
      </> : <p>No hay reservas futuras afectadas.</p>}
      <div className="activity-fields activity-cancellation-reason">
        <label htmlFor="activity-cancellation-reason">Motivo de la cancelación (obligatorio)</label>
        <textarea id="activity-cancellation-reason" value={reason} onChange={(event) => setReason(event.target.value)}
          maxLength={500} rows={3} required disabled={busy} />
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="reservation-actions">
        <button className="catalog-button secondary" type="button" disabled={busy} onClick={close}>Volver</button>
        <button className="catalog-button" type="submit" disabled={busy || !reason.trim()}>
          {busy ? "Cancelando…" : "Confirmar cancelación definitiva"}
        </button>
      </div>
    </form> : <>
      {query.data?.status === "cancelled" ? <p role="status">Esta actividad ya está cancelada.</p>
        : <QueryFeedback error={query.error} retry={query.retry}>Consultando las reservas futuras…</QueryFeedback>}
      <div className="reservation-actions">
        <button className="catalog-button secondary" type="button"
          onClick={() => query.data?.status === "cancelled" ? onCancelled(0) : close()}>Volver</button>
      </div>
    </>}
  </dialog>;
}
