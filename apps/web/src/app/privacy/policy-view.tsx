"use client";

import { useRef, useState } from "react";
import { SignInCard, SignInNotice } from "../sign-in/sign-in-card";
import type { CurrentPolicy } from "./current-policy";
import "./policy.css";

export function PolicyView({ policy, destination }: { policy: CurrentPolicy; destination?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [stale, setStale] = useState(false);

  async function accept() {
    if (!checked || saving || stale || !destination) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/me/aceptaciones-politica", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ policyId: policy.id, version: policy.version, accepted: true }),
        signal: AbortSignal.timeout(12000),
      });
      if (response.status === 401) return window.location.replace("/");
      if (response.status === 409) {
        setChecked(false);
        setStale(true);
        setMessage("La política cambió. Consulte la nueva versión antes de aceptar.");
        return;
      }
      if (response.status !== 204) throw new Error("Acceptance failed");
      window.location.replace(destination);
    } catch {
      setMessage("No pudimos confirmar su aceptación. Intente de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SignInCard title={policy.name}>
      <p>Versión {policy.version}</p>
      {destination && <p>Para continuar en AgendaLab, consulte la política y confirme su aceptación.</p>}
      <button className="catalog-button secondary" onClick={() => dialog.current?.showModal()}>
        Leer la política completa
      </button>
      <dialog ref={dialog} className="policy-dialog" aria-labelledby="policy-title">
        <h2 id="policy-title">{policy.name} · Versión {policy.version}</h2>
        <a href={policy.documentPath} target="_blank" rel="noopener noreferrer">Abrir el PDF en otra pestaña</a>
        <iframe title="Documento de la política de tratamiento de datos" src={policy.documentPath} />
        <form method="dialog"><button className="catalog-button" autoFocus>Cerrar</button></form>
      </dialog>
      {message && <SignInNotice tone="warning" title="Revise la aceptación">{message}</SignInNotice>}
      {destination ? (
        <>
          <label className="policy-consent">
            <input type="checkbox" checked={checked} disabled={saving || stale}
              onChange={(event) => setChecked(event.target.checked)} />
            Acepto la política de tratamiento de datos personales, versión {policy.version}.
          </label>
          {stale
            ? <button className="catalog-button" onClick={() => window.location.reload()}>Consultar versión vigente</button>
            : <button className="catalog-button" disabled={!checked || saving} onClick={accept}>
                {saving ? "Guardando…" : "Aceptar y continuar"}
              </button>}
        </>
      ) : <a className="catalog-button secondary" href="/">Volver al inicio</a>}
    </SignInCard>
  );
}
