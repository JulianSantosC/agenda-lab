"use client";

import { useRef, useState } from "react";
import { CatalogRequestError, mutateCatalogData } from "../catalog/catalog-api";

interface DailyLimit { dailyReservationLimit: number; }

export function DailyLimitForm({ path, limit }: { path: string; limit: number }) {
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

  return <form aria-label="Límite diario de reservas" className="catalog-card reservation-card" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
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

