"use client";

import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";
import { PracticeAttendanceDialog, type AttendanceReservation } from "../agenda/practice-attendance-dialog";
import { QueryFeedback } from "../catalog/catalog-parts";
import { useCatalogData } from "../catalog/use-catalog-data";
import { formatDateTime } from "../catalog/reservation-dates";

interface ScanResult {
  result: string;
  message: string;
  attemptId: string;
  reference: string | null;
  attemptedAt: string;
  laboratoryName?: string;
  reservation?: AttendanceReservation;
}

function readImage(source: CanvasImageSource, width: number, height: number, canvas: HTMLCanvasElement) {
  const scale = Math.min(1, 960 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(image.data, image.width, image.height)?.data ?? null;
}

const resultLabels: Record<string, string> = {
  ready: "Válido · pendiente de confirmar",
  unknown: "No válido · código desconocido",
  wrong_laboratory: "No válido · otro laboratorio",
  changed: "No válido · cambió la franja",
  not_confirmed: "No válido · reserva sin confirmar",
  outside_slot: "No válido · fuera de franja",
  duplicate: "Ingreso ya registrado",
  practice_cancelled: "No válido · práctica cancelada",
};

interface RecentEntry {
  id: string;
  reference: string | null;
  attemptedAt: string;
  result: string;
  actualAttendees: number | null;
  message: string;
}

export function EntryScanner({ laboratoryId, summary, close, onSearch, onSuccess }: {
  laboratoryId: string; summary: string; close: () => void; onSearch: () => void; onSuccess: (message: string) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const rejection = useRef<HTMLHeadingElement>(null);
  const recent = useCatalogData<RecentEntry[]>(`laboratories/${laboratoryId}/attendance/entries`);
  const fileInput = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const camera = useRef<MediaStream | null>(null);
  const timer = useRef<number>(undefined);
  const active = useRef(false);
  const busy = useRef(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [manual, setManual] = useState(false);
  const [result, setResult] = useState<ScanResult>();

  function stopCamera() {
    window.clearTimeout(timer.current);
    camera.current?.getTracks().forEach((track) => track.stop());
    camera.current = null;
  }

  useEffect(() => {
    active.current = true;
    heading.current?.focus();
    return () => { active.current = false; stopCamera(); };
  }, []);

  useEffect(() => {
    if (result && !result.reservation) rejection.current?.focus();
  }, [result]);

  async function submit(value: string) {
    if (busy.current || !value.trim()) return;
    busy.current = true;
    stopCamera();
    setCameraOn(false);
    setLoading(true);
    setError("");
    setResult(undefined);
    try {
      const response = await fetch(`/api/laboratories/${laboratoryId}/attendance/entries`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: value.trim() }), signal: AbortSignal.timeout(10000),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(typeof body.message === "string" ? body.message : "El código no pudo verificarse.");
      if (!active.current) return;
      setResult(body);
      recent.retry();
      setToken("");
    } catch (failure) {
      setError(failure instanceof Error && failure.name === "Error" ? failure.message : "No pudimos comprobar el código. Intente de nuevo.");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  async function startCamera() {
    if (busy.current || camera.current) return;
    busy.current = true;
    setLoading(true);
    setError("");
    setResult(undefined);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      const preview = video.current;
      if (!active.current || !preview) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      camera.current = stream;
      preview.srcObject = stream;
      setCameraOn(true);
      await preview.play();
      const canvas = document.createElement("canvas");
      function scanFrame() {
        if (!camera.current || !preview) return;
        const code = preview.videoWidth ? readImage(preview, preview.videoWidth, preview.videoHeight, canvas) : null;
        if (code) void submit(code);
        else timer.current = window.setTimeout(scanFrame, 180);
      }
      timer.current = window.setTimeout(scanFrame, 180);
    } catch {
      stopCamera();
      setCameraOn(false);
      setError("No pudimos abrir la cámara. Puede seleccionar una imagen del código QR o ingresar el código.");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  async function scanFile(file: File) {
    if (busy.current) return;
    stopCamera();
    setCameraOn(false);
    busy.current = true;
    setLoading(true);
    setError("");
    setResult(undefined);
    let bitmap: ImageBitmap | undefined;
    let code: string | null = null;
    try {
      bitmap = await createImageBitmap(file);
      code = readImage(bitmap, bitmap.width, bitmap.height, document.createElement("canvas"));
      if (!code) setError("No encontramos un código QR en la imagen. Seleccione una imagen más clara.");
    } catch {
      setError("No pudimos leer la imagen. Seleccione una imagen válida del código QR.");
    } finally {
      bitmap?.close();
      busy.current = false;
      setLoading(false);
    }
    if (code && active.current) await submit(code);
  }

  function reset() {
    setResult(undefined);
    setError("");
    setManual(false);
    requestAnimationFrame(() => heading.current?.focus());
  }

  return <div className="attendance-scanner">
    <p className="catalog-muted">Administración › Ingreso y asistencia</p>
    <h1 ref={heading} tabIndex={-1}>Validar ingreso</h1>
    <p className="catalog-muted">{summary}</p>
    <button className="catalog-button secondary" type="button" onClick={close}>Ver asistencia de la franja</button>
    <div className="attendance-columns">
      <div className="catalog-card attendance-panel">
        {result?.reservation ? <PracticeAttendanceDialog kind="attendance" byPlace checkIn entryAttemptId={result.attemptId}
          reservation={result.reservation} onClose={reset} onSuccess={onSuccess} onConflict={(message) => {
            reset();
            setError(message);
            recent.retry();
          }} /> : result ? <>
          <div className="attendance-alert failure" role="status">
            <h2 tabIndex={-1} ref={rejection}>{result.result === "duplicate" ? "Ingreso ya registrado" : "No válido"}</h2>
            <p>{result.message}</p>
          </div>
          <dl className="attendance-summary">
            {result.reference && <div><dt>Código</dt><dd>{result.reference}</dd></div>}
            {result.laboratoryName && <div><dt>Laboratorio de la reserva</dt><dd>{result.laboratoryName}</dd></div>}
            <div><dt>Intento registrado</dt><dd>{formatDateTime(result.attemptedAt)}</dd></div>
          </dl>
          <div className="reservation-actions">
            <button className="catalog-button secondary" type="button" onClick={onSearch}>Buscar reserva manualmente</button>
            <button className="catalog-button" type="button" onClick={reset}>Escanear otro código</button>
          </div>
        </> : <>
          <div className="entry-preview">
            <video ref={video} hidden={!cameraOn} playsInline muted aria-label="Vista previa de la cámara" />
            <div className="entry-frame" aria-hidden="true" />
            <p>Apunte la cámara al código QR del estudiante</p>
          </div>
          {error && <p className="reservation-error" role="alert">{error}</p>}
          <div className="entry-controls">
            <button className="catalog-button" type="button" disabled={loading} onClick={() => {
              if (!cameraOn) void startCamera();
              else { stopCamera(); setCameraOn(false); }
            }}>{cameraOn ? "Detener cámara" : "Activar cámara"}</button>
            <button className="catalog-button secondary" type="button" disabled={loading} onClick={() => fileInput.current?.click()}>
              Seleccionar imagen del código QR
            </button>
            <input ref={fileInput} type="file" accept="image/*" aria-label="Imagen del código QR" hidden disabled={loading} onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void scanFile(file);
            }} />
            {!manual && <button className="catalog-button secondary" type="button" onClick={() => {
              stopCamera();
              setCameraOn(false);
              setManual(true);
              requestAnimationFrame(() => document.getElementById("entry-token")?.focus());
            }} disabled={loading}>Ingresar código manualmente</button>}
          </div>
          {manual && <form onSubmit={(event) => { event.preventDefault(); void submit(token); }} aria-busy={loading}>
            <div className="agenda-field">
              <label htmlFor="entry-token">Código del QR</label>
              <input id="entry-token" value={token} autoComplete="off" disabled={loading}
                onChange={(event) => setToken(event.target.value)} />
            </div>
            <button className="catalog-button" type="submit" disabled={loading || !token.trim()}>Validar código</button>
          </form>}
          {loading && <p role="status">Procesando…</p>}
        </>}
      </div>
      <section className="catalog-card attendance-panel" aria-labelledby="recent-entries">
        <h2 id="recent-entries">Últimos intentos de validación</h2>
        <p className="catalog-muted">Cada intento queda registrado con administrador, fecha, hora y resultado.</p>
        {!recent.data ? <QueryFeedback error={recent.error} retry={recent.retry}>Consultando los intentos…</QueryFeedback>
          : !recent.data.length ? <p>Sin intentos de validación.</p> : <ul className="entry-history">{recent.data.map((entry) => <li key={entry.id}>
            <div><strong>{entry.reference ?? "Sin referencia"}</strong><br />
              <span className="catalog-muted">{formatDateTime(entry.attemptedAt)}</span></div>
            <span className={`badge reservation-status ${entry.result === "valid" ? "success" : entry.result === "ready" ? "warning" : "error"}`}>
              {entry.result === "valid" ? `Válido · ${entry.actualAttendees ?? "Sin conteo"} ${entry.actualAttendees === 1 ? "asistente" : "asistentes"}` : resultLabels[entry.result] ?? entry.message}
            </span>
          </li>)}</ul>}
      </section>
    </div>
  </div>;
}
