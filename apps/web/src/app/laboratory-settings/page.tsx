"use client";

import { useRef, useState } from "react";
import { CatalogRequestError, mutateCatalogData } from "../catalog/catalog-api";
import { QueryFeedback, Tricolor } from "../catalog/catalog-parts";
import { useCatalogData } from "../catalog/use-catalog-data";

import { TrainingSettings } from "./training-settings";

interface DailyLimit { dailyReservationLimit: number; }

function DailyLimitForm({ path, limit }: { path: string; limit: number }) {
  const [saved, setSaved] = useState(limit);
  const [draft, setDraft] = useState(String(limit));
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const pending = useRef(false);

  async function save() {
    if (pending.current) return;
    const value = Number(draft);
    setNotice("");
    if (!/^\d+$/.test(draft) || value < 1 || value > 32767) {
      setInvalid(true);
      setError("Ingrese un número entero entre 1 y 32.767.");
      field.current?.focus();
      return;
    }
    pending.current = true;
    setError("");
    setInvalid(false);
    setBusy(true);
    try {
      const { dailyReservationLimit } = await mutateCatalogData<DailyLimit>(path, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dailyReservationLimit: value }),
      });
      setSaved(dailyReservationLimit);
      setDraft(String(dailyReservationLimit));
      setNotice("Se guardó el límite diario de reservas.");
    } catch (failure) {
      setError(failure instanceof CatalogRequestError ? failure.message : "No pudimos confirmar el cambio. Inténtelo de nuevo.");
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  return <form className="catalog-card reservation-card" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
    <label htmlFor="daily-reservation-limit"><strong>Límite diario de reservas</strong></label>
    <input ref={field} id="daily-reservation-limit" type="number" min={1} max={32767} inputMode="numeric"
      required disabled={busy} value={draft} aria-invalid={invalid || undefined}
      aria-describedby={`daily-limit-help${invalid ? " daily-limit-error" : ""}`}
      onChange={(event) => { setDraft(event.target.value); setError(""); setInvalid(false); setNotice(""); }} />
    <p className="catalog-muted" id="daily-limit-help">Máximo por estudiante y fecha en este laboratorio. Incluye capacitaciones y solicitudes activas en lista de espera.</p>
    {error && <p role="alert" id="daily-limit-error" className="form-error">{error}</p>}
    <p role="status">{busy ? "Guardando el límite diario…" : notice}</p>
    <div className="reservation-actions">
      <button className="catalog-button secondary" type="button" disabled={busy || draft === String(saved)} onClick={() => {
        setDraft(String(saved)); setError(""); setInvalid(false); setNotice(""); field.current?.focus();
      }}>Cancelar cambios</button>
      <button className="catalog-button" type="submit" disabled={busy || draft === String(saved)}>Guardar cambios</button>
    </div>
  </form>;
}

export default function LaboratorySettingsPage() {
  const [laboratory, setLaboratory] = useState("");
  const labs = useCatalogData<{ id: string; name: string }[]>("me/review-laboratories");
  const lab = laboratory || labs.data?.[0]?.id;
  const path = lab ? `laboratories/${lab}/daily-reservation-limit` : null;
  const settings = useCatalogData<DailyLimit>(path);

  return <>
    <h1>Configuración del laboratorio</h1>
    <Tricolor />
    {labs.data ? (lab ? <>
      {labs.data.length > 1 ? <div className="attendee-form">
        <label htmlFor="settings-laboratory">Laboratorio</label>
        <select id="settings-laboratory" value={lab} onChange={(event) => setLaboratory(event.target.value)}>
          {labs.data.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </div> : <p className="catalog-muted">{labs.data[0].name}</p>}
      {path && settings.data ? <DailyLimitForm key={path} path={path} limit={settings.data.dailyReservationLimit} /> :
        <QueryFeedback error={settings.error} retry={settings.retry}>Consultando el límite diario…</QueryFeedback>}
      <TrainingSettings key={lab} laboratoryId={lab} />
    </> : <p>No tiene laboratorios asignados.</p>) :
      <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback>}
  </>;
}
