"use client";

import { useState } from "react";

// Downloads one of the report exports with the filters currently applied on the screen. The file is requested with
// fetch so a failure (no permission, invalid filter, too many rows) is shown here in Spanish instead of leaving the page.
export function ExportButton({ laboratoryId, kind, params, label = "Exportar CSV" }: {
  laboratoryId: string;
  kind: "reservations" | "occupancy" | "no-show" | "demand" | "late-events" | "follow-up-users";
  params: Record<string, string | undefined>;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function download() {
    setBusy(true);
    setError("");
    setDone(false);
    try {
      const query = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])));
      const response = await fetch(`/api/laboratories/${laboratoryId}/reports/exports/${kind}?${query}`, { cache: "no-store" });
      if (!response.ok) {
        const { message } = (await response.json().catch(() => ({}))) ?? {};
        throw new Error(Array.isArray(message) ? message.join(" ") : typeof message === "string" ? message : "No pudimos preparar el archivo. Inténtelo de nuevo.");
      }
      const filename = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? `${kind}.csv`;
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setDone(true);
    } catch (problem) {
      setError(problem instanceof Error && problem.name !== "TypeError" ? problem.message : "No se pudo conectar con AgendaLab. Inténtelo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="export-action">
    <button type="button" className="catalog-button secondary" disabled={busy} aria-busy={busy} onClick={download}>
      {busy ? "Preparando archivo…" : label}
    </button>
    {done && <p className="catalog-muted" role="status">Archivo descargado.</p>}
    {error && <p className="reservation-error" role="alert">{error}</p>}
  </div>;
}