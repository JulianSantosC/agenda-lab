"use client";

import Link from "next/link";
import { useState } from "react";
import { StudentShell } from "../catalog/student-shell";
import { QueryFeedback } from "../catalog/catalog-parts";
import { useCatalogData } from "../catalog/use-catalog-data";
import { DailyLimitForm } from "./daily-limit-form";
import { LaboratoryForm, type Laboratory } from "./laboratory-form";

import { TrainingSettings } from "./training-settings";

interface DailyLimit { dailyReservationLimit: number; }

const title = "Configuración del laboratorio";

function AccessDenied() {
  return <main className="catalog-main" id="main-content" tabIndex={-1}>
    <h1>{title}</h1>
    <div className="catalog-card laboratory-denied">
      <div className="laboratory-alert" data-kind="error" role="alert">
        <strong>No tiene permisos suficientes</strong>
        <p>Solo las personas autorizadas para este laboratorio pueden ver y modificar su configuración.</p>
      </div>
      <Link href="/" className="catalog-button">Volver al panel principal</Link>
    </div>
  </main>;
}

export default function LaboratorySettingsPage() {
  const [historyVersion, setHistoryVersion] = useState(0);
  const [selected, setSelected] = useState("");
  const labs = useCatalogData<{ id: string; publicId: string; name: string }[]>("me/review-laboratories");
  const lab = labs.data?.find(({ publicId }) => publicId === selected) ?? labs.data?.[0];
  const path = lab?.publicId ? `laboratories/${lab.publicId}` : null;
  const settings = useCatalogData<Laboratory>(path);
  const denied = labs.status === 403 || labs.data?.length === 0 ||
    settings.status === 403 || settings.status === 404 || (!!lab && !path);

  if (denied) return <div className="catalog-shell"><AccessDenied /></div>;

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
