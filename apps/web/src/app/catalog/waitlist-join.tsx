"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CatalogRequestError, mutateCatalogData, type Activity, type AvailableSlot, type WaitlistEntry,
  type WaitlistType, waitlistReasons, waitlistStates } from "./catalog-api";
import { Breadcrumbs, Tricolor } from "./catalog-parts";
import { formatReservationDate, formatReservationTimeRange } from "./reservation-dates";

export function WaitlistJoin({ activity, slot, attendees, onBack }: {
  activity: Activity;
  slot: AvailableSlot & { waitlistType: WaitlistType };
  attendees: number;
  onBack: () => void;
}) {
  const [preference, setPreference] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState("");
  const [entry, setEntry] = useState<WaitlistEntry>();
  const heading = useRef<HTMLHeadingElement>(null);
  const firstChoice = useRef<HTMLInputElement>(null);
  const pending = useRef(false);

  useEffect(() => { heading.current?.focus(); }, [entry]);

  async function join() {
    if (pending.current) return;
    if (preference === undefined) {
      setInvalid(true);
      firstChoice.current?.focus();
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    const path = `laboratories/${activity.laboratoryId}/waitlist-entries`;
    const storageKey = `agendalab:waitlist:${activity.laboratoryId}:${slot.id}:${attendees}:${slot.waitlistType}:${preference}`;
    const key = sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
    sessionStorage.setItem(storageKey, key);
    try {
      const result = await mutateCatalogData<WaitlistEntry>(path, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify({ activityId: activity.id, timeSlotId: slot.id, attendees, type: slot.waitlistType, acceptsOtherSlot: preference }),
      });
      sessionStorage.removeItem(storageKey);
      setEntry(result);
    } catch (failure) {
      const rejected = failure instanceof CatalogRequestError && failure.status >= 400 && failure.status < 500;
      if (rejected) sessionStorage.removeItem(storageKey);
      setUncertain(!rejected);
      setError(rejected ? failure.message : "No pudimos confirmar la inscripción. Reintente la misma solicitud o consulte Mis reservas.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <section className="reservation-flow" aria-labelledby="waitlist-join-heading">
    <Breadcrumbs activity={activity} availability current="Lista de espera" />
    <h1 ref={heading} tabIndex={-1} id="waitlist-join-heading">
      {entry ? (entry.status === "waiting" ? "Inscripción en lista de espera confirmada" : "Estado de su solicitud") : "Ingrese a la lista de espera"}
    </h1>
    <Tricolor />
    <div className="catalog-card reservation-card">
      <dl className="reservation-details">
        <div><dt>Actividad</dt><dd>{activity.name}</dd></div>
        <div><dt>Laboratorio</dt><dd>{activity.laboratoryName}</dd></div>
        <div><dt>Franja elegida</dt><dd>{formatReservationDate(slot.startsAt)} · {formatReservationTimeRange(slot.startsAt, slot.endsAt)}</dd></div>
        <div><dt>Asistentes</dt><dd>{attendees}</dd></div>
        <div><dt>Motivo</dt><dd>{waitlistReasons[slot.waitlistType]}</dd></div>
      </dl>
      {entry ? <div>
        <p role="status">{entry.position === null ? waitlistStates[entry.status] : `Posición actual: ${entry.position}`}</p>
        <Link className="catalog-button" href="/reservations#waitlist-entries">Ver mis listas de espera</Link>
      </div> : <form noValidate onSubmit={(event) => { event.preventDefault(); void join(); }}>
        <p>Entrar en espera cuenta para su límite diario. Su solicitud vence al iniciar la franja elegida.</p>
        <fieldset className="waitlist-preference" aria-describedby={invalid ? "waitlist-preference-error" : undefined} disabled={busy || uncertain}>
          <legend>¿Acepta otra franja para esta actividad?</legend>
          <label>
            <input ref={firstChoice} type="radio" name="slot-preference" checked={preference === false}
              onChange={() => { setPreference(false); setInvalid(false); }} />
            <span>Solo esta franja</span>
          </label>
          <label>
            <input type="radio" name="slot-preference" checked={preference === true}
              onChange={() => { setPreference(true); setInvalid(false); }} />
            <span>Sí, acepto otra franja</span>
          </label>
          {invalid && <p className="form-error" role="alert" id="waitlist-preference-error">Elija una de las dos opciones.</p>}
        </fieldset>
        {error && <p role="alert" className="reservation-error">{error}</p>}
        {busy && <p role="status">Enviando su solicitud…</p>}
        <div className="reservation-actions">
          <button type="button" className="catalog-button secondary" onClick={onBack} disabled={busy}>Volver a las franjas</button>
          <button type="submit" className="catalog-button" disabled={busy}>{uncertain ? "Reintentar la misma inscripción" : "Ingresar a la lista de espera"}</button>
          {uncertain && <Link href="/reservations#waitlist-entries">Ver mis listas de espera</Link>}
        </div>
      </form>}
    </div>
  </section>;
}
