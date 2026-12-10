"use client";

import { useEffect, useRef, useState } from "react";
import { formatDateTime } from "../catalog/reservation-dates";

interface Preview {
  confirmation: string;
  affected: { id: string; reference: string | null; startsAt: string; attendees: number | null }[];
}

export function ActivityCancellation({ name, endpoint, close, onCancelled }: {
  name: string; endpoint: string; close: () => void; onCancelled: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pending = useRef(false);
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);

  async function submit() {
    if (pending.current || !reason.trim()) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, confirmation: preview?.confirmation }), signal: AbortSignal.timeout(12000),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "No pudimos cancelar la actividad.");
      if (result.status === "cancelled") onCancelled();
      else if (result.status === "confirmation_required") {
        setPreview(result);
        requestAnimationFrame(() => heading.current?.focus());
      }
    } catch (failure) {
      setError(failure instanceof Error && failure.name === "Error" ? failure.message : "No pudimos comprobar la cancelación. Intente de nuevo.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <dialog className="reservation-dialog" ref={dialog} aria-labelledby="activity-cancellation-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) close(); }}>
    <h2 id="activity-cancellation-title" ref={heading} tabIndex={-1} autoFocus>Cancelar actividad definitivamente</h2>
    <p>«{name}» dejará de aparecer en el catálogo y no se podrá reactivar.</p>
    <form className="activity-form" aria-busy={busy} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <label>Motivo de la cancelación
        <textarea required maxLength={500} rows={3} value={reason} readOnly={busy || !!preview} onChange={(event) => setReason(event.target.value)} />
      </label>
      {preview && (preview.affected.length ? <>
        <p>Estas reservas futuras quedarán canceladas por el laboratorio y sus responsables recibirán un aviso.</p>
        <ul>{preview.affected.map(({ id, reference, startsAt, attendees }) => <li key={id}>
          {reference ?? `Reserva ${id}`} · {formatDateTime(startsAt)}{attendees !== null && ` · ${attendees} asistentes`}
        </li>)}</ul>
      </> : <p>La actividad no tiene reservas futuras afectadas.</p>)}
      {error && <p role="alert" className="reservation-error">{error}</p>}
      <div className="reservation-actions">
        <button className="catalog-button secondary" type="button" disabled={busy} onClick={close}>Volver a editar</button>
        <button className="catalog-button" type="submit" disabled={busy || !reason.trim()}>
          {busy ? "Procesando…" : preview ? "Confirmar cancelación definitiva" : "Revisar reservas afectadas"}
        </button>
      </div>
    </form>
  </dialog>;
}
