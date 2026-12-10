"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CatalogRequestError, mutateCatalogData, type WaitlistEntry, waitlistReasons, waitlistStates } from "../catalog/catalog-api";
import { QueryFeedback } from "../catalog/catalog-parts";
import { formatReservationDate, formatReservationTimeRange } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";
import { reservationStatuses } from "./reservation-status";

export function OwnWaitlists() {
  const { data, error, retry } = useCatalogData<WaitlistEntry[]>("me/waitlist-entries");
  const [selected, setSelected] = useState<WaitlistEntry>();
  const [busy, setBusy] = useState(false);
  const [withdrawalError, setWithdrawalError] = useState("");
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pending = useRef(false);
  const refreshOnClose = useRef(false);

  useEffect(() => { if (selected) dialog.current?.showModal(); }, [selected]);
  useLayoutEffect(() => { if (notice && !selected) feedback.current?.focus(); }, [notice, selected]);

  function close() {
    setSelected(undefined);
    if (refreshOnClose.current) {
      refreshOnClose.current = false;
      retry();
      requestAnimationFrame(() => document.getElementById("waitlist-entries")?.focus());
    } else {
      trigger.current?.focus();
    }
  }

  async function withdraw() {
    if (!selected || pending.current) return;
    pending.current = true;
    setBusy(true);
    setWithdrawalError("");
    try {
      await mutateCatalogData<WaitlistEntry>(
        `laboratories/${selected.laboratoryId}/waitlist-entries/${selected.id}/withdrawals`, { method: "POST" },
      );
      setSelected(undefined);
      setNotice(`Se retiró de la lista de espera de ${selected.activityName}.`);
      retry();
    } catch (failure) {
      if (failure instanceof CatalogRequestError && [404, 409].includes(failure.status)) refreshOnClose.current = true;
      setWithdrawalError(failure instanceof CatalogRequestError ? failure.message : "No pudimos confirmar el retiro. Inténtelo de nuevo.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <section className="own-waitlists" aria-labelledby="waitlist-entries">
    <h2 id="waitlist-entries" tabIndex={-1}>Listas de espera</h2>
    <p ref={feedback} role="status" tabIndex={-1} className={notice ? "cancellation-success" : "catalog-visually-hidden"}>{notice}</p>
    {data ? (data.length ? <ul className="own-reservation-list">
      {data.map((entry) => {
        const assignment = entry.assignment;
        const status = assignment ? reservationStatuses.get(assignment.status) : undefined;
        return <li key={`${entry.laboratoryId}-${entry.id}`}>
        <article className="catalog-card own-reservation">
          <header className="own-reservation-heading">
            <h3>{entry.activityName}</h3>
            <span className={`badge reservation-status ${status?.tone ?? (entry.status === "waiting" ? "warning" : "neutral")}`}>
              {status?.label ?? waitlistStates[entry.status]}
            </span>
          </header>
          <p className="catalog-muted">{entry.laboratoryName}</p>
          <p className="reservation-slot"><time dateTime={entry.startsAt}>{formatReservationDate(entry.startsAt)}</time>
            {` · ${formatReservationTimeRange(entry.startsAt, entry.endsAt)}`}</p>
          <dl className="reservation-details">
            <div><dt>Motivo</dt><dd>{waitlistReasons[entry.type]}</dd></div>
            <div><dt>Preferencia</dt><dd>{entry.acceptsOtherSlot ? "Acepta otra franja" : "Solo la franja elegida"}</dd></div>
            <div><dt>Asistentes</dt><dd>{entry.attendees ?? "Sin registro"}</dd></div>
            {entry.position !== null && <div><dt>Posición</dt><dd>{entry.position}</dd></div>}
          </dl>
          {entry.outcomeReason && <p>{entry.outcomeReason}</p>}
          {assignment && <>
            {Date.parse(assignment.startsAt) !== Date.parse(entry.startsAt) && <p>Franja asignada: <time dateTime={assignment.startsAt}>
              {formatReservationDate(assignment.startsAt)}</time> · {formatReservationTimeRange(assignment.startsAt, assignment.endsAt)}</p>}
            <Link className="catalog-button secondary" href={`/reservations?laboratoryId=${entry.laboratoryId}&reservationId=${assignment.reservationId}`}>
              Ver reserva<span className="catalog-visually-hidden"> de {entry.activityName}</span>
            </Link>
          </>}
          {entry.status === "waiting" && <button className="catalog-button secondary" type="button" onClick={(event) => {
            trigger.current = event.currentTarget;
            setNotice("");
            setWithdrawalError("");
            setSelected(entry);
          }}>Retirarme de la lista<span className="catalog-visually-hidden"> de {entry.activityName}</span></button>}
        </article>
      </li>; })}
    </ul> : <div className="catalog-card empty-reservations"><p>No tiene solicitudes en listas de espera.</p></div>) :
      <QueryFeedback error={error} retry={retry}>Consultando sus listas de espera…</QueryFeedback>}
    {selected && <dialog ref={dialog} className="reservation-dialog" aria-labelledby="withdraw-waitlist-title" onClose={close}
      onCancel={(event) => { if (pending.current) event.preventDefault(); }}>
      <h2 id="withdraw-waitlist-title">¿Desea retirarse de la lista de espera?</h2>
      <p>{selected.activityName} · {formatReservationDate(selected.startsAt)} · {formatReservationTimeRange(selected.startsAt, selected.endsAt)}</p>
      {withdrawalError && <p className="reservation-error" role="alert">{withdrawalError}</p>}
      {busy && <p role="status">Registrando el retiro…</p>}
      <div className="reservation-actions">
        <button type="button" autoFocus className="catalog-button secondary" disabled={busy} onClick={() => dialog.current?.close()}>Volver</button>
        <button type="button" className="catalog-button" disabled={busy || refreshOnClose.current} onClick={() => void withdraw()}>Sí, retirarme</button>
      </div>
    </dialog>}
  </section>;
}
