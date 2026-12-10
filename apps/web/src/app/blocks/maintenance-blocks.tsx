"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Activity } from "../catalog/catalog-api";
import { QueryFeedback } from "../catalog/catalog-parts";
import { formatDateTime, formatReservationDate, formatReservationTimeRange } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";
import { reservationStatuses } from "../reservations/reservation-status";

interface Block {
  id: string;
  activityId: string | null;
  activityName: string | null;
  startsAt: string;
  endsAt: string;
  reason: string;
}

interface Affected {
  id: string;
  reference: string | null;
  activityName: string;
  responsibleName: string;
  attendees: number | null;
  status: string;
  startsAt: string;
  endsAt: string;
}

type Dialog = { kind: "confirm"; affected: Affected[] } | { kind: "remove"; block: Block };

// The laboratory works in Colombia time; the browser sends the offset explicitly.
const withOffset = (local: string) => `${local}${local.length === 16 ? ":00" : ""}-05:00`;

export function MaintenanceBlocks({ laboratoryId }: { laboratoryId?: string }) {
  const labs = useCatalogData<{ id: string; name: string }[]>(laboratoryId ? null : "me/review-laboratories");
  const activities = useCatalogData<Activity[]>("catalog/activities");
  const [selectedLab, setSelectedLab] = useState("");
  const [activityId, setActivityId] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog>();
  const sending = useRef(false);
  const dialogElement = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const lab = laboratoryId || selectedLab || labs.data?.[0]?.id;
  const blocks = useCatalogData<Block[]>(lab ? `laboratories/${lab}/blocks` : null);
  const labActivities = (activities.data ?? []).filter((activity) => activity.laboratoryId === lab);

  useEffect(() => {
    if (dialog && !dialogElement.current?.open) dialogElement.current?.showModal();
  }, [dialog]);

  function closeDialog() {
    if (sending.current) return;
    dialogElement.current?.close();
    setDialog(undefined);
    setDialogError("");
    if (trigger.current?.isConnected) trigger.current.focus();
    else heading.current?.focus();
  }

  async function send(method: "POST" | "DELETE", path: string, body?: unknown) {
    const response = await fetch(`/api/${path}`, {
      method,
      ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, ok: response.ok, result: await response.json() };
  }

  const messageOf = (result: { message?: string | string[] }) =>
    Array.isArray(result.message) ? result.message.join(" ") : result.message || "No pudimos completar la operación. Inténtelo de nuevo.";

  async function createBlock(confirmCancellations: boolean) {
    if (sending.current || !lab) return;
    sending.current = true;
    setBusy(true);
    setError("");
    setDialogError("");
    try {
      const { status, ok, result } = await send("POST", `laboratories/${lab}/blocks`, {
        ...(activityId ? { activityId } : {}),
        startsAt: withOffset(startsAt),
        endsAt: withOffset(endsAt),
        reason: reason.trim(),
        confirmCancellations,
      });
      if (status === 409 && result.code === "block_has_reservations") {
        // Nothing was saved yet: the administrator must confirm the cancellations.
        setDialog({ kind: "confirm", affected: result.affected });
        return;
      }
      if (!ok) throw new Error(messageOf(result));
      setNotice(result.cancelledReservations > 0
        ? `Bloqueo creado. Se cancelaron ${result.cancelledReservations} ${result.cancelledReservations === 1 ? "reserva" : "reservas"} y se avisó a las personas responsables.`
        : "Bloqueo creado. Las franjas del rango ya no están disponibles.");
      setActivityId("");
      setStartsAt("");
      setEndsAt("");
      setReason("");
      dialogElement.current?.close();
      setDialog(undefined);
      blocks.retry();
      heading.current?.focus();
    } catch (failure) {
      const message = failure instanceof Error && failure.name !== "TypeError" && failure.name !== "SyntaxError" ? failure.message
        : "No pudimos crear el bloqueo. Inténtelo de nuevo.";
      if (dialog) setDialogError(message);
      else setError(message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function removeBlock(block: Block) {
    if (sending.current || !lab) return;
    sending.current = true;
    setBusy(true);
    setDialogError("");
    try {
      const { ok, result } = await send("DELETE", `laboratories/${lab}/blocks/${block.id}`);
      if (!ok) throw new Error(messageOf(result));
      setNotice("Bloqueo quitado. Las franjas del rango vuelven a estar disponibles.");
      dialogElement.current?.close();
      setDialog(undefined);
      blocks.retry();
      heading.current?.focus();
    } catch (failure) {
      setDialogError(failure instanceof Error && failure.name !== "TypeError" && failure.name !== "SyntaxError" ? failure.message
        : "No pudimos quitar el bloqueo. Inténtelo de nuevo.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    if (!startsAt || !endsAt) return setError("Ingrese la fecha y hora de inicio y de fin.");
    if (endsAt <= startsAt) return setError("La fecha y hora final debe ser posterior a la inicial.");
    if (!reason.trim()) return setError("Escriba el motivo del bloqueo.");
    void createBlock(false);
  }

  return (
    <section aria-labelledby="blocks-heading">
      {laboratoryId ? <h2 id="blocks-heading" tabIndex={-1} ref={heading}>Bloqueos por mantenimiento</h2>
        : <h1 id="blocks-heading" tabIndex={-1} ref={heading}>Bloqueos del laboratorio</h1>}
      <p className="catalog-muted">Bloquee franjas por mantenimiento de equipos o espacios para que nadie pueda reservarlas.</p>
      {!laboratoryId && !labs.data && <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback>}
      {labs.data?.length === 0 && <p className="catalog-card">Su cuenta no tiene un laboratorio asignado.</p>}
      {lab && <>
        {labs.data && labs.data.length > 1 && (
          <div className="agenda-field">
            <label htmlFor="block-lab">Laboratorio</label>
            <select id="block-lab" value={lab} onChange={(event) => { setSelectedLab(event.target.value); setActivityId(""); setNotice(""); }}>
              {labs.data.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
            </select>
          </div>
        )}
        <div role="status">{notice && <p className="cancellation-success">{notice}</p>}</div>
        <form className="block-form" noValidate onSubmit={submit}>
          <h2>Nuevo bloqueo</h2>
          <div className="agenda-field">
            <label htmlFor="block-activity">Qué se bloquea</label>
            <select id="block-activity" value={activityId} disabled={busy} onChange={(event) => setActivityId(event.target.value)}>
              <option value="">Todo el laboratorio</option>
              {labActivities.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
            </select>
          </div>
          <div className="block-form-dates">
            <div className="agenda-field">
              <label htmlFor="block-start">Inicio</label>
              <input id="block-start" type="datetime-local" value={startsAt} disabled={busy} required
                onChange={(event) => { setStartsAt(event.target.value); setError(""); }} />
            </div>
            <div className="agenda-field">
              <label htmlFor="block-end">Fin</label>
              <input id="block-end" type="datetime-local" value={endsAt} min={startsAt || undefined} disabled={busy} required
                onChange={(event) => { setEndsAt(event.target.value); setError(""); }} />
            </div>
          </div>
          <div className="agenda-field">
            <label htmlFor="block-reason">Motivo del bloqueo</label>
            <textarea id="block-reason" rows={3} maxLength={500} value={reason} disabled={busy} required
              aria-describedby="block-reason-help" onChange={(event) => { setReason(event.target.value); setError(""); }} />
            <p id="block-reason-help" className="catalog-muted">Si hay reservas en el rango, las personas responsables recibirán este motivo.</p>
          </div>
          {error && <p className="reservation-error" role="alert">{error}</p>}
          <div>
            <button type="submit" className="catalog-button" disabled={busy}>{busy && !dialog ? "Revisando…" : "Bloquear franjas"}</button>
          </div>
        </form>

        <h2>Bloqueos activos</h2>
        {!blocks.data && <QueryFeedback error={blocks.error} retry={blocks.retry}>Consultando los bloqueos…</QueryFeedback>}
        {blocks.data?.length === 0 && <p className="catalog-card" role="status">No hay bloqueos activos.</p>}
        <ul className="block-list">
          {blocks.data?.map((block) => (
            <li key={block.id} className="catalog-card block-card">
              <div>
                <h3>{block.activityName ?? "Todo el laboratorio"}</h3>
                <p>{formatDateTime(block.startsAt)} – {formatDateTime(block.endsAt)}</p>
                <p className="catalog-muted">Motivo: {block.reason}</p>
              </div>
              <button type="button" className="catalog-button secondary"
                onClick={(event) => { trigger.current = event.currentTarget; setDialogError(""); setDialog({ kind: "remove", block }); }}>
                Quitar bloqueo<span className="catalog-visually-hidden"> de {block.activityName ?? "todo el laboratorio"} del {formatDateTime(block.startsAt)}</span>
              </button>
            </li>
          ))}
        </ul>
      </>}

      <dialog ref={dialogElement} className="reservation-dialog" aria-labelledby="block-dialog-title"
        onCancel={(event) => { event.preventDefault(); closeDialog(); }}>
        {dialog?.kind === "confirm" && <>
          <h2 id="block-dialog-title">Hay reservas en este rango</h2>
          <p>Al confirmar, {dialog.affected.length === 1 ? "esta reserva pasará" : `estas ${dialog.affected.length} reservas pasarán`} a
            {" "}«Cancelada por el laboratorio». Las personas responsables recibirán el motivo en AgendaLab y por correo.</p>
          <p className="catalog-muted">Si prefiere moverlas a otra franja antes de bloquear, use «Reprogramar» en la <Link href="/agenda">agenda</Link>.</p>
          <ul className="block-affected">
            {dialog.affected.map((reservation) => (
              <li key={reservation.id}>
                <p><strong>{reservation.activityName}</strong> · {reservation.responsibleName}</p>
                <p>{formatReservationDate(reservation.startsAt)} · {formatReservationTimeRange(reservation.startsAt, reservation.endsAt)}</p>
                <p className="catalog-muted">
                  {reservation.attendees === null ? "Asistentes sin registrar" : `Asistentes: ${reservation.attendees}`}
                  {" · "}{reservationStatuses.get(reservation.status)?.label ?? "Estado sin clasificar"}
                  {reservation.reference && <> · {reservation.reference}</>}
                </p>
              </li>
            ))}
          </ul>
          {dialogError && <p className="reservation-error" role="alert">{dialogError}</p>}
          <div className="reservation-actions">
            <button type="button" className="catalog-button secondary" disabled={busy} autoFocus onClick={closeDialog}>Volver</button>
            <button type="button" className="catalog-button" disabled={busy} onClick={() => void createBlock(true)}>
              {busy ? "Bloqueando…" : `Confirmar y cancelar ${dialog.affected.length === 1 ? "la reserva" : `las ${dialog.affected.length} reservas`}`}
            </button>
          </div>
        </>}
        {dialog?.kind === "remove" && <>
          <h2 id="block-dialog-title">¿Quitar este bloqueo?</h2>
          <p>{dialog.block.activityName ?? "Todo el laboratorio"} · {formatDateTime(dialog.block.startsAt)} – {formatDateTime(dialog.block.endsAt)}</p>
          <p>Las franjas del rango volverán a estar disponibles de inmediato. Las reservas que se cancelaron al crear el bloqueo no se restauran.</p>
          {dialogError && <p className="reservation-error" role="alert">{dialogError}</p>}
          <div className="reservation-actions">
            <button type="button" className="catalog-button secondary" disabled={busy} autoFocus onClick={closeDialog}>Mantener bloqueo</button>
            <button type="button" className="catalog-button" disabled={busy} onClick={() => void removeBlock(dialog.block)}>
              {busy ? "Quitando…" : "Sí, quitar bloqueo"}
            </button>
          </div>
        </>}
      </dialog>
    </section>
  );
}