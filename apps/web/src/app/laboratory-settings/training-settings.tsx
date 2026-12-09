"use client";

import { useState } from "react";
import { mutateCatalogData } from "../catalog/catalog-api";
import { QueryFeedback } from "../catalog/catalog-parts";
import { formatDateTime, formatReservationTimeRange } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";

interface Configuration {
  name: string;
  maxAttendees: number | null;
  slots: { id: string; startsAt: string; endsAt: string }[];
}

function TrainingForm({ path, initial, capacity }: { path: string; initial: Configuration; capacity: number }) {
  const [configuration, setConfiguration] = useState(initial);
  const [addSlot, setAddSlot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  return <form className="catalog-card reservation-card" onSubmit={async (event) => {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setConfiguration(await mutateCatalogData<Configuration>(path, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
          maxAttendees: Number(fields.get("capacity")),
          ...(addSlot && { slot: { date: fields.get("date"), startTime: fields.get("start"), endTime: fields.get("end") } }),
        }),
      }));
      setNotice(addSlot ? "Se guardó la franja de capacitación." : "Se guardó el cupo de capacitación.");
      setAddSlot(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos guardar la capacitación. Inténtelo de nuevo.");
    } finally {
      setBusy(false);
    }
  }}>
    <h3>{configuration.name}</h3>
    <fieldset className="training-fields" disabled={busy}>
      <legend>Configuración de la capacitación</legend>
      <label htmlFor="training-capacity">Cupo máximo por franja</label>
      <input id="training-capacity" name="capacity" type="number" min={1} max={capacity} required
        defaultValue={configuration.maxAttendees ?? 1} aria-describedby="training-capacity-help" />
      <p className="catalog-muted" id="training-capacity-help">El cambio de cupo se aplica a nuevas solicitudes. Las personas ya inscritas conservan su reserva.</p>
      <label><input type="checkbox" checked={addSlot} onChange={(event) => setAddSlot(event.target.checked)} /> Agregar una franja</label>
      {addSlot && <>
        <label htmlFor="training-date">Fecha</label>
        <input id="training-date" name="date" type="date" required />
        <label htmlFor="training-start">Hora de inicio</label>
        <input id="training-start" name="start" type="time" required />
        <label htmlFor="training-end">Hora de fin</label>
        <input id="training-end" name="end" type="time" required />
        <p className="catalog-muted">Hora de Bogotá.</p>
      </>}
    </fieldset>
    {error && <p role="alert" className="form-error">{error}</p>}
    <p role="status">{busy ? "Guardando la capacitación…" : notice}</p>
    <button className="catalog-button" type="submit" disabled={busy}>Guardar capacitación</button>
    <h4>Próximas franjas</h4>
    {configuration.slots.length ? <ul>{configuration.slots.map((slot) => <li key={slot.id}>
      {formatDateTime(slot.startsAt)} · {formatReservationTimeRange(slot.startsAt, slot.endsAt)}
    </li>)}</ul> : <p>Todavía no hay franjas publicadas.</p>}
  </form>;
}

export function TrainingSettings({ laboratoryId }: { laboratoryId: string }) {
  const [selected, setSelected] = useState("");
  const base = `laboratories/${laboratoryId}`;
  const { data, error, retry } = useCatalogData<{ capacity: number; activities: { id: string; name: string }[] }>(
    `${base}/training-configuration`,
  );
  const activity = selected || data?.activities[0]?.id;
  const path = activity ? `${base}/activities/${activity}/training` : null;
  const configuration = useCatalogData<Configuration>(path);
  return <section className="laboratory-training" aria-labelledby="training-settings-heading">
    <h2 id="training-settings-heading">Capacitaciones</h2>
    {!data ? <QueryFeedback error={error} retry={retry}>Consultando las actividades…</QueryFeedback> :
      !path ? <p>Este laboratorio no tiene actividades activas que requieran capacitación.</p> : <>
        <div className="laboratory-selector">
          <label htmlFor="training-activity">Actividad que requiere capacitación</label>
          <select id="training-activity" value={activity} onChange={(event) => setSelected(event.target.value)}>
            {data.activities.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        {configuration.data ? <TrainingForm key={path} path={path} initial={configuration.data} capacity={data.capacity} /> :
          <QueryFeedback error={configuration.error} retry={configuration.retry}>Consultando la capacitación…</QueryFeedback>}
      </>}
  </section>;
}
