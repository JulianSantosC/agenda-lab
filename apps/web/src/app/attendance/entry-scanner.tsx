"use client";

import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";
import { formatDateTime } from "../catalog/reservation-dates";

interface ScanResult {
  result: string;
  message: string;
  reservationId?: string;
  registeredAt?: string;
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

export function EntryScanner({ laboratoryId, close, onEntry }: {
  laboratoryId: string; close: () => void; onEntry: (reservationId: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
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
  const [result, setResult] = useState<ScanResult>();

  function stopCamera() {
    window.clearTimeout(timer.current);
    camera.current?.getTracks().forEach((track) => track.stop());
    camera.current = null;
  }

  useEffect(() => {
    active.current = true;
    dialog.current?.showModal();
    return () => { active.current = false; stopCamera(); };
  }, []);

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
      setResult(body);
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

  return <dialog ref={dialog} className="reservation-dialog entry-scanner" aria-labelledby="entry-scanner-title"
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <h2 id="entry-scanner-title" tabIndex={-1} autoFocus>Escanear código QR</h2>
    <p>Verifique el código de una reserva de este laboratorio.</p>
    {error && <p className="reservation-error" role="alert">{error}</p>}
    {result && <p className={result.result === "valid" ? "cancellation-success" : "reservation-error"} role="status">
      {result.message} {result.registeredAt && formatDateTime(result.registeredAt)}
    </p>}
    {result?.reservationId && <button type="button" className="catalog-button" onClick={() => onEntry(result.reservationId!)}>
      Registrar asistentes
    </button>}
    <video ref={video} hidden={!cameraOn} playsInline muted aria-label="Vista previa de la cámara" />
    <button className="catalog-button secondary" type="button" disabled={loading} onClick={() => {
      if (!cameraOn) void startCamera();
      else { stopCamera(); setCameraOn(false); }
    }}>{cameraOn ? "Detener cámara" : "Activar cámara"}</button>
    <div className="entry-image-control">
      <button className="catalog-button secondary" type="button" disabled={loading} onClick={() => fileInput.current?.click()}>
        Seleccionar imagen del código QR
      </button>
      <input ref={fileInput} type="file" accept="image/*" aria-label="Imagen del código QR" hidden disabled={loading} onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) void scanFile(file);
      }} />
    </div>
    <form onSubmit={(event) => { event.preventDefault(); void submit(token); }} aria-busy={loading}>
      <div className="agenda-field">
        <label htmlFor="entry-token">Código leído</label>
        <input id="entry-token" value={token} autoComplete="off" maxLength={512} disabled={loading}
          onChange={(event) => setToken(event.target.value)} />
      </div>
      <div className="reservation-actions">
        <button className="catalog-button secondary" type="button" onClick={close}>Cerrar</button>
        <button className="catalog-button" type="submit" disabled={loading || !token.trim()}>{loading ? "Procesando…" : "Validar código"}</button>
      </div>
    </form>
  </dialog>;
}
