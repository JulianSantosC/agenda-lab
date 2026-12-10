"use client";

import { useEffect, useRef, useState } from "react";
import { formatReservationDate, formatReservationTimeRange } from "../catalog/reservation-dates";
import { type PracticeDecision, practiceDecisionLabels } from "../reservations/practice-decision";

export const attendanceRecordLabels = {
  qr: "Por QR",
  manual: "Registro manual",
  correction: "Asistencia corregida",
};

export interface AgendaAttendance {
  actualAttendees: number | null;
  minimumAttendees: number;
  maximumAttendees: number;
  groupAttendees?: number | null;
  attendancePlaces?: number[] | null;
  entryAt?: string | null;
  activityMaximum?: number;
  canCheckIn?: boolean;
  attendanceRecord?: { registeredAt: string; registeredBy: string | null; source: keyof typeof attendanceRecordLabels } | null;
  canRecordAttendance: boolean;
  canDecidePractice: boolean;
  canCorrectAttendance?: boolean;
  closedWithoutDecision: boolean;
}

export type AttendanceReservation = {
  id: string;
  revision: number;
  laboratoryId: string;
  activityName: string;
  responsibleName: string;
  courseGroup?: string | null;
  reference?: string | null;
  attendees?: number | null;
  startsAt: string;
  endsAt: string;
  attendance: AgendaAttendance;
};

export function PracticeAttendanceDialog({ kind, reservation, byPlace = false, checkIn = false, entryAttemptId, onClose, onSuccess, onConflict }: {
  kind: "attendance" | "decision" | "correction";
  byPlace?: boolean;
  checkIn?: boolean;
  entryAttemptId?: string;
  reservation: AttendanceReservation;
  onClose: (refresh: boolean) => void;
  onSuccess: (message: string) => void;
  onConflict: (message: string) => void;
}) {
  const { actualAttendees, minimumAttendees, groupAttendees } = reservation.attendance;
  const maximumAttendees = checkIn || kind === "correction"
    ? reservation.attendance.activityMaximum ?? reservation.attendance.maximumAttendees
    : Math.max(reservation.attendance.maximumAttendees, actualAttendees ?? 0);
  const minimumCount = groupAttendees === undefined ? actualAttendees : groupAttendees;
  const deciding = kind === "decision";
  const correcting = kind === "correction";
  const title = entryAttemptId ? "Válido" : checkIn ? "Registrar asistencia manual" : deciding ? "Decidir si se realiza la práctica" : correcting ? "Corregir asistencia" : actualAttendees === null ? "Registrar asistencia" : "Actualizar asistencia";
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const countInput = useRef<HTMLInputElement>(null);
  const placesInput = useRef<HTMLFieldSetElement>(null);
  const firstOption = useRef<HTMLInputElement>(null);
  const reasonInput = useRef<HTMLTextAreaElement>(null);
  const inFlight = useRef(false);
  const [count, setCount] = useState(actualAttendees?.toString() ?? "");
  const previousPlaces = reservation.attendance.attendancePlaces ?? null;
  const [places, setPlaces] = useState<number[] | undefined>(previousPlaces ?? undefined);
  const visiblePlaces = correcting ? Math.max(maximumAttendees, ...(previousPlaces ?? [])) : maximumAttendees;
  const [result, setResult] = useState<PracticeDecision["result"]>();
  const [reason, setReason] = useState("");
  const [invalidField, setInvalidField] = useState<"count" | "result" | "reason">();
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const lowerLimit = entryAttemptId ? 1 : correcting || actualAttendees === null ? 0 : actualAttendees + 1;

  useEffect(() => {
    dialog.current?.showModal();
    heading.current?.focus();
  }, []);

  function close() {
    if (inFlight.current) return;
    dialog.current?.close();
    onClose(uncertain);
  }

  async function submit() {
    if (inFlight.current) return;
    const actual = byPlace ? places?.length ?? -1 : Number(count);
    if (!deciding && ((!byPlace && count === "") || !Number.isInteger(actual) || actual < lowerLimit || actual > maximumAttendees || places?.some((place) => place > maximumAttendees))) {
      setInvalidField("count");
      (byPlace ? placesInput : countInput).current?.focus();
      return;
    }
    if (deciding && !result) {
      setInvalidField("result");
      firstOption.current?.focus();
      return;
    }
    if ((deciding || correcting) && !reason.trim()) {
      setInvalidField("reason");
      reasonInput.current?.focus();
      return;
    }

    inFlight.current = true;
    setBusy(true);
    setFailure("");
    const endpoint = deciding ? "practice-decisions" : checkIn ? "attendance/check-in" : "attendance";
    try {
      const response = await fetch(`/api/laboratories/${reservation.laboratoryId}/reservations/${reservation.id}/${endpoint}`, {
        method: correcting ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedRevision: reservation.revision, expectedActualAttendees: deciding ? minimumCount : actualAttendees,
          ...(deciding ? { result, reason: reason.trim(), expectedMinimumAttendees: minimumAttendees } : {
            actualAttendees: actual, ...(entryAttemptId && { entryAttemptId }), ...(byPlace && { attendancePlaces: places }),
            ...(correcting && { reason: reason.trim(), expectedAttendancePlaces: previousPlaces }),
          }),
        }),
      });
      const saved = await response.json();
      if (response.ok && (deciding ? saved.result === result : saved.actualAttendees === actual)) {
        dialog.current?.close();
        const belowMinimum = (saved.groupAttendees ?? actual) < saved.minimumAttendees;
        if (entryAttemptId) {
          onSuccess(belowMinimum ? "Ingreso registrado por QR. El conteo está por debajo del mínimo de la actividad." : "Ingreso registrado por QR.");
          return;
        }
        onSuccess(result ? `Decisión guardada. ${practiceDecisionLabels[result]}.` : correcting ? "Corrección de asistencia guardada." : belowMinimum
          ? "Asistencia registrada manualmente. El conteo está por debajo del mínimo de la actividad."
          : "Asistencia registrada manualmente.");
        return;
      }
      if (response.ok || response.status >= 500) throw new Error();
      const message = Array.isArray(saved.message) ? saved.message.join(" ") : saved.message;
      if ([401, 403, 404, 409].includes(response.status)) {
        dialog.current?.close();
        onConflict(message || "Revise la reserva actualizada en la agenda.");
      } else {
        setUncertain(false);
        setFailure(message || "No se pudo guardar. Revise los datos e inténtelo de nuevo.");
      }
    } catch {
      setUncertain(true);
      setFailure("No pudimos comprobar el resultado. Intente guardar de nuevo.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const content = <>
      {entryAttemptId ? <div className="attendance-alert success">
        <h2 id="practice-attendance-title" ref={heading} tabIndex={-1}>{title}</h2>
        <p>La reserva puede ingresar.</p>
      </div> : <h2 id="practice-attendance-title" ref={heading} tabIndex={-1}>{title}</h2>}
      {entryAttemptId ? <dl className="attendance-summary">
        <div><dt>Actividad</dt><dd>{reservation.activityName}</dd></div>
        <div><dt>Solicitante</dt><dd>{reservation.responsibleName}</dd></div>
        <div><dt>Franja</dt><dd>{formatReservationTimeRange(reservation.startsAt, reservation.endsAt)}</dd></div>
        <div><dt>Personas reservadas</dt><dd>{reservation.attendees ?? "Sin dato"}</dd></div>
      </dl> : <>
        <p>{reservation.responsibleName} · {reservation.activityName}{reservation.reference && ` · Código ${reservation.reference}`}
          {reservation.attendees != null && ` · Reservaron ${reservation.attendees}`}</p>
        <p>{formatReservationDate(reservation.startsAt)} · {formatReservationTimeRange(reservation.startsAt, reservation.endsAt)}</p>
      </>}
      {correcting && <div className="reservation-notice attendance-correction-summary">
        <strong>{actualAttendees === null ? "Registro anterior sin asistencia capturada" : `Asistentes registrados antes de la corrección: ${actualAttendees}`}</strong>
        <p>Confirme quién asistió y escriba el motivo del cambio. La bitácora conservará ambos registros.</p>
      </div>}
      {deciding && <p className="reservation-notice deadline-notice">
        {groupAttendees === undefined ? "Asistentes registrados" : "Asistentes registrados en la agrupación"}: {minimumCount}. Mínimo de la actividad: {minimumAttendees}.
      </p>}
      <form noValidate aria-busy={busy} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        {deciding ? (
          <>
            <fieldset className="radio-options" disabled={busy || uncertain} aria-describedby={invalidField === "result" ? "practice-result-error" : undefined}>
              <legend>Decisión</legend>
              {Object.entries(practiceDecisionLabels).map(([value, label], index) => (
                <label key={value}>
                  <input type="radio" name="practice-result" value={value} checked={result === value} ref={index === 0 ? firstOption : null}
                    required aria-invalid={invalidField === "result"}
                    onChange={() => { setResult(value as PracticeDecision["result"]); setInvalidField(undefined); }} /> {label}
                </label>
              ))}
              {invalidField === "result" && <p id="practice-result-error" className="form-error" role="alert">Seleccione si la práctica se realiza.</p>}
            </fieldset>
            <div className="agenda-field">
              <label htmlFor="practice-reason">Motivo de la decisión</label>
              <textarea id="practice-reason" ref={reasonInput} rows={4} maxLength={500} required value={reason} readOnly={busy || uncertain}
                aria-invalid={invalidField === "reason"} aria-describedby={invalidField === "reason" ? "practice-reason-error" : undefined}
                onChange={(event) => { setReason(event.target.value); setInvalidField(undefined); }} />
              {invalidField === "reason" && <p id="practice-reason-error" className="form-error" role="alert">Escriba el motivo de la decisión.</p>}
            </div>
          </>
        ) : byPlace ? (
          <fieldset className="attendance-places" ref={placesInput} tabIndex={-1} disabled={busy || uncertain} aria-describedby="attendance-places-help">
            <legend>Cupos que asistieron</legend>
            <p id="attendance-places-help">Marque cada cupo después de verificar quién llegó. {places?.length ?? 0} {places?.length === 1 ? "asistente" : "asistentes"}. Máximo {maximumAttendees} para esta actividad.</p>
            {Array.from({ length: visiblePlaces }, (_, index) => index + 1).map((place) => <label key={place}>
              <input type="checkbox" checked={places?.includes(place) ?? false}
                disabled={place > maximumAttendees && !places?.includes(place)} onChange={(event) => {
                setPlaces(event.target.checked ? [...(places ?? []), place].sort((a, b) => a - b) : (places ?? []).filter((value) => value !== place));
                setInvalidField(undefined);
              }} /> {place === 1 && !reservation.courseGroup ? "Persona responsable" : `Asistente ${place}`}
            </label>)}
            {lowerLimit === 0 && <label><input type="checkbox" checked={places?.length === 0} onChange={(event) => {
              setPlaces(event.target.checked ? [] : undefined);
              setInvalidField(undefined);
            }} /> No llegó ninguna persona</label>}
            {invalidField === "count" && <p className="form-error" role="alert">{places?.some((place) => place > maximumAttendees)
              ? `Quite los cupos que superan el máximo de ${maximumAttendees} para esta actividad.`
              : `Seleccione un total válido de cupos, de ${lowerLimit} a ${maximumAttendees}.`}</p>}
          </fieldset>
        ) : (
          <div className="agenda-field">
            <label htmlFor="practice-attendees">Asistentes que llegaron</label>
            <input id="practice-attendees" ref={countInput} type="number" inputMode="numeric" min={lowerLimit} max={maximumAttendees} required
              value={count} readOnly={busy || uncertain} aria-invalid={invalidField === "count"}
              aria-describedby={invalidField === "count" ? "practice-count-help practice-count-error" : "practice-count-help"}
              onChange={(event) => { setCount(event.target.value); setInvalidField(undefined); }} />
            <p id="practice-count-help" className="catalog-muted">Mínimo de la actividad: {minimumAttendees}. Puede registrar de {lowerLimit} a {maximumAttendees} asistentes.</p>
            {invalidField === "count" && <p id="practice-count-error" className="form-error" role="alert">Ingrese un número entero entre {lowerLimit} y {maximumAttendees}.</p>}
          </div>
        )}
        {correcting && <div className="agenda-field">
          <label htmlFor="attendance-correction-reason">Motivo de la corrección</label>
          <textarea id="attendance-correction-reason" ref={reasonInput} rows={3} maxLength={500} required value={reason}
            readOnly={busy || uncertain} aria-invalid={invalidField === "reason"}
            aria-describedby={invalidField === "reason" ? "attendance-correction-error" : undefined}
            onChange={(event) => { setReason(event.target.value); setInvalidField(undefined); }} />
          {invalidField === "reason" && <p id="attendance-correction-error" className="form-error" role="alert">Escriba el motivo de la corrección.</p>}
        </div>}
        {checkIn && <p className="catalog-muted">Se registrará la hora actual y su usuario como responsable.</p>}
        {failure && <p className="reservation-error" role="alert">{failure}</p>}
        <div className="reservation-actions">
          <button type="button" className="catalog-button secondary" disabled={busy} onClick={close}>{entryAttemptId ? "Escanear otro código" : checkIn || correcting ? "Cancelar" : byPlace ? "Volver a asistencia" : "Volver a la agenda"}</button>
          <button type="submit" className="catalog-button" disabled={busy}>
            {busy ? "Guardando…" : uncertain ? "Guardar de nuevo" : deciding ? "Guardar decisión" : correcting ? "Guardar corrección" : entryAttemptId ? "Registrar ingreso" : checkIn ? "Registrar asistencia" : "Guardar asistencia"}
          </button>
        </div>
      </form>
  </>;
  if (entryAttemptId) return <section aria-labelledby="practice-attendance-title">{content}</section>;
  return <dialog ref={dialog} className="reservation-dialog practice-attendance-dialog" aria-labelledby="practice-attendance-title"
    onCancel={(event) => { event.preventDefault(); close(); }}>{content}</dialog>;
}
