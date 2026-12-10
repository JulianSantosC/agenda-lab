"use client";

import Link from "next/link";
import { useState } from "react";
import { StudentShell } from "../catalog/student-shell";
import { QueryFeedback } from "../catalog/catalog-parts";
import { useCatalogData } from "../catalog/use-catalog-data";
import { DailyLimitForm } from "./daily-limit-form";
import { LaboratoryForm, type Laboratory } from "./laboratory-form";
import { LaboratoryHistory } from "./laboratory-history";
import { LaboratoryUsers } from "./laboratory-users";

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
  const denied = labs.errorStatus === 403 || labs.data?.length === 0 ||
    settings.errorStatus === 403 || settings.errorStatus === 404 || (!!lab && !path);

  if (denied) return <div className="catalog-shell"><AccessDenied /></div>;

  return <StudentShell admin>
    <p className="laboratory-breadcrumb catalog-muted">Administración › {title}</p>
    <h1>{title}</h1>
    <p className="catalog-muted laboratory-intro">Estos datos se muestran a los estudiantes. La capacidad máxima limita el número de personas por franja.</p>
    {settings.data && <Link href="#laboratory-users" className="catalog-button secondary">Usuarios y roles</Link>}
    {labs.data && labs.data.length > 1 && <div className="laboratory-selector">
      <label htmlFor="settings-laboratory">Laboratorio</label>
      <select id="settings-laboratory" value={lab?.publicId} onChange={(event) => setSelected(event.target.value)}>
        {labs.data.map(({ publicId, name }) => <option key={publicId} value={publicId}>{name}</option>)}
      </select>
    </div>}
    {!labs.data ? <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback> :
      path && lab && settings.data ? <>
        <LaboratoryForm key={path} path={path} laboratory={settings.data} onAccessLost={settings.retry}
          onSaved={() => setHistoryVersion((version) => version + 1)} />
        <LaboratoryHistory key={`${path}/${historyVersion}`} path={path} />
        <div className="laboratory-daily-limit">
          <DailyLimitForm key={lab.id} path={`laboratories/${lab.id}/daily-reservation-limit`} limit={settings.data.dailyReservationLimit} />
        </div>
        <LaboratoryUsers key={`${path}/users`} path={`${path}/users`} />
      </> : <QueryFeedback error={settings.error} retry={settings.retry}>Consultando la configuración…</QueryFeedback>}
  </StudentShell>;
}
