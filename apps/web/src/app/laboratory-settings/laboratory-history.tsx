"use client";

import { useState } from "react";
import { QueryFeedback } from "../catalog/catalog-parts";
import { formatDateTime } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";
import { labels, SettingsDialog } from "./laboratory-form";

interface SettingsChange {
  version: string;
  changedAt: string;
  changedBy: string | null;
  changes: Partial<Record<keyof typeof labels, {
    previous: string | number | null;
    current: string | number | null;
  }>>;
}

function ChangeSummary({ change }: { change: SettingsChange }) {
  return <p><time dateTime={change.changedAt}>{formatDateTime(change.changedAt)}</time>
    {change.changedBy ? ` · ${change.changedBy}` : ""} · {change.version}</p>;
}

export function LaboratoryHistory({ path }: { path: string }) {
  const history = useCatalogData<SettingsChange[]>(`${path}/settings/history`);
  const [open, setOpen] = useState(false);
  const latest = history.data?.[0];

  return <section className="catalog-card laboratory-history" aria-label="Historial de configuración">
    {history.data ? <div>
      <strong>Última modificación</strong>
      {latest ? <ChangeSummary change={latest} /> : <p>Aún no hay cambios registrados.</p>}
    </div> : <QueryFeedback error={history.error} retry={history.retry}>Consultando el historial…</QueryFeedback>}
    {latest && <button className="catalog-button secondary" onClick={() => setOpen(true)}>Ver historial</button>}
    {open && <SettingsDialog title="Historial de configuración" onClose={() => setOpen(false)}>
      <p>Se muestran hasta 25 cambios recientes.</p>
      <ol className="laboratory-conflicts laboratory-audit">
        {history.data?.map((change) => <li key={change.version}>
          <ChangeSummary change={change} />
          <dl>
            {(Object.keys(labels) as (keyof typeof labels)[]).map((key) => {
              const values = change.changes[key];
              return values && <div key={key}>
                <dt>{labels[key]}</dt>
                <dd>{values.previous ?? "Sin dato"} → {values.current ?? "Sin dato"}</dd>
              </div>;
            })}
          </dl>
        </li>)}
      </ol>
      <div className="reservation-actions">
        <button className="catalog-button secondary" onClick={() => setOpen(false)}>Cerrar</button>
      </div>
    </SettingsDialog>}
  </section>;
}
