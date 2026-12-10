"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { QueryFeedback } from "../catalog/catalog-parts";
import { formatDateTime, formatReservationDate, formatReservationTimeRange } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";
import { FollowUpDialog, remainingReviewsLabel } from "../reservations/follow-up-note";
import { type ReviewLaboratory, ReviewLaboratorySelector } from "./review-laboratory";

interface Review {
  id: string;
  activity: string;
  applicant: string;
  attendees: number | null;
  startsAt: string;
  endsAt: string;
  deadline: string;
  decidedAt: string | null;
  reason: string | null;
  followUpRemaining: number | null;
  followUpUserId?: string;
  followUp?: { noteId: string; remainingReviews: number; state: "pending" | "counted" | "closed" };
  reservationStatus: string;
  training?: boolean;
  trainingPending?: boolean;
  status: string;
  reviews: { type: string; status: string }[];
}

type Decision = "approve" | "reject";
const states: Record<string, string> = { on_hold: "Pendiente", approved: "Aprobada", rejected: "Rechazada", completed: "Cerrada" };

function Slot({ review }: { review: Review }) {
  return <p>{formatReservationDate(review.startsAt)} · {formatReservationTimeRange(review.startsAt, review.endsAt)} ·{" "}
    {review.attendees === null ? "Asistentes sin registrar" : `${review.attendees} ${review.attendees === 1 ? "asistente" : "asistentes"}`}</p>;
}

export default function ReviewsPage() {
  const profile = useCatalogData<{ role?: string }>("auth/me");
  const instructor = profile.data?.role === "instructor";
  const labs = useCatalogData<ReviewLaboratory[]>("me/review-laboratories");
  const [selectedLab, setSelectedLab] = useState("");
  const [status, setStatus] = useState<"pending" | "resolved">("pending");
  const [selected, setSelected] = useState<{ review: Review; decision: Decision }>();
  const [followUp, setFollowUp] = useState<{ userId: string; laboratoryId: string; responsibleName: string; noteId?: string }>();
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const reasonInput = useRef<HTMLTextAreaElement>(null);
  const lab = selectedLab || labs.data?.[0]?.id;
  const path = lab ? `laboratories/${lab}/reviews` : null;
  const queue = useCatalogData<Review[]>(path ? `${path}?status=${status}` : null);

  useEffect(() => {
    if (selected && !dialog.current?.open) dialog.current?.showModal();
  }, [selected]);

  function closeDecision() {
    dialog.current?.close();
    setSelected(undefined);
    if (trigger.current?.isConnected) trigger.current.focus();
    else heading.current?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected || !path || sending.current) return;
    if (selected.decision === "reject" && !reason.trim()) {
      setError("Ingrese el motivo del rechazo.");
      reasonInput.current?.focus();
      return;
    }
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/${path}/${selected.review.id}/decisions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: selected.decision, ...(selected.decision === "reject" ? { reason } : {}) }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) queue.retry();
        throw new Error(Array.isArray(result.message) ? result.message.join(" ") : result.message || "No pudimos registrar la decisión.");
      }
      setNotice(result.status === "rejected" ? "Rechazo registrado. Se liberó el cupo y se programó el envío del aviso."
        : result.reservationStatus === "confirmed" ? "Solicitud aprobada. La reserva quedó confirmada."
          : result.reservationStatus === "expired" ? "La aprobación quedó registrada. La solicitud venció antes de completarse."
            : result.reservationStatus === "rejected" ? "Su aprobación quedó registrada. Otra revisión rechazó la solicitud."
              : "Aprobación registrada. Aún falta otra revisión para confirmar la reserva.");
      closeDecision();
      heading.current?.focus();
      queue.retry();
    } catch (failure) {
      setError(failure instanceof Error && failure.name !== "TypeError" ? failure.message
        : "No pudimos registrar la decisión. Inténtelo de nuevo.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="review-page" aria-labelledby="review-heading">
      <h1 id="review-heading" tabIndex={-1} ref={heading}>{instructor ? "Avales" : "Solicitudes de reserva"}</h1>
      <p className="catalog-muted">Apruebe o rechace las solicitudes de reserva que requieren su revisión.</p>
      {profile.data?.role === "laboratory_admin" && <Link className="catalog-button secondary" href="/reviews/waitlists">Listas de espera</Link>}
      {!labs.data && <QueryFeedback error={labs.error} retry={labs.retry}>Consultando sus laboratorios…</QueryFeedback>}
      {labs.data?.length === 0 && <p className="catalog-card review-card">No tiene solicitudes de reserva asignadas.</p>}
      {lab && labs.data && <>
        <ReviewLaboratorySelector laboratories={labs.data} value={lab} onChange={(id) => { setSelectedLab(id); setNotice(""); }} />
        <div className="review-filters" role="group" aria-label="Estado de la solicitud">
          <button type="button" aria-pressed={status === "pending"} onClick={() => setStatus("pending")}>
            Pendientes{status === "pending" && queue.data ? ` (${queue.data.length})` : ""}
          </button>
          <button type="button" aria-pressed={status === "resolved"} onClick={() => setStatus("resolved")}>Resueltas</button>
        </div>
        <div role="status">{notice && <p className="review-banner review-result">{notice}</p>}</div>
        {status === "pending" && <p className="review-banner">Las solicitudes se ordenan por fecha de la franja. El cupo se retiene durante 24 horas desde el envío o hasta que empiece la franja, lo que ocurra primero.</p>}
        {!queue.data && <QueryFeedback error={queue.error} retry={queue.retry}>Consultando solicitudes…</QueryFeedback>}
        {queue.data?.length === 0 && <p className="catalog-card review-card">{status === "pending" ? "No hay solicitudes pendientes." : "No hay solicitudes resueltas."}</p>}
        <ul className="review-list">
          {queue.data?.map((review) => (
            <li key={review.id}>
              <article className="catalog-card review-card">
                <header>
                  <h2>{review.activity}</h2>
                  {status === "pending" && <span className="badge reservation-status warning">Vence el {formatDateTime(review.deadline)}</span>}
                </header>
                <Slot review={review} />
                <p>Solicitante: {review.applicant}</p>
                {review.training && status === "pending" && <p>Verifique la disponibilidad del horario fuera de AgendaLab antes de aprobar esta capacitación.</p>}
                {review.trainingPending && <p>La práctica requiere que se apruebe la capacitación vinculada.</p>}
                <div className="review-states">
                  <span>Revisiones:</span>
                  {review.reviews.map((entry, index) => <span key={`${entry.type}-${index}`} className={`badge reservation-status ${entry.status === "approved" ? "success" : entry.status === "rejected" ? "error" : "warning"}`}>
                    {entry.type === "admin_approval" ? "Aprobación del laboratorio" : "Aval docente"} · {states[entry.status]}
                  </span>)}
                </div>
                {(review.followUp || review.followUpRemaining !== null || review.followUpUserId) && <div className="review-follow-up">
                  {review.followUp ? <>
                    <span className={`badge reservation-status ${review.followUp.state === "pending" ? "warning" : "neutral"}`}>Revisión por seguimiento</span>
                    <p>{review.followUp.state === "pending" ? remainingReviewsLabel(review.followUp.remainingReviews)
                      : review.followUp.state === "counted" ? "La decisión contó para el seguimiento."
                        : "La asignación se cerró sin decisión del laboratorio."}</p>
                  </> : review.followUpRemaining !== null && <p>Nota de seguimiento vigente · {remainingReviewsLabel(review.followUpRemaining)}</p>}
                  {review.followUpUserId && <button type="button" className="catalog-button secondary" onClick={(event) => {
                    trigger.current = event.currentTarget;
                    setFollowUp({ userId: review.followUpUserId!, laboratoryId: lab, responsibleName: review.applicant,
                      noteId: review.followUp?.noteId });
                  }}>Ver nota de seguimiento<span className="catalog-visually-hidden"> de {review.applicant}</span></button>}
                </div>}
                {status === "resolved" && <>
                  {review.reservationStatus === "expired" && <p>Solicitud cancelada por vencimiento.</p>}
                  {review.decidedAt && <p>Decisión registrada el {formatDateTime(review.decidedAt)}.</p>}
                  {review.reason && <p>Motivo: {review.reason}</p>}
                </>}
                {status === "pending" && <div className="review-actions">
                  {(["reject", "approve"] as const).map((decision) => <button type="button" key={decision}
                    aria-label={`${decision === "reject" ? "Rechazar" : "Aprobar"} solicitud de ${review.applicant} para ${review.activity}`}
                    className={`catalog-button ${decision === "reject" ? "secondary" : ""}`}
                    onClick={(event) => { trigger.current = event.currentTarget; setReason(""); setError(""); setSelected({ review, decision }); }}>
                    {decision === "reject" ? "Rechazar" : "Aprobar"}
                  </button>)}
                </div>}
              </article>
            </li>
          ))}
        </ul>
      </>}
      <dialog ref={dialog} className="review-dialog catalog-card" aria-labelledby="review-dialog-title"
        onCancel={(event) => { event.preventDefault(); if (!busy) closeDecision(); }}>
        {selected && <form noValidate onSubmit={(event) => void submit(event)}>
          <h2 id="review-dialog-title">{selected.decision === "reject" ? "Rechazar solicitud" : "Aprobar solicitud"}</h2>
          <p>{selected.review.applicant} · {selected.review.activity}</p>
          <Slot review={selected.review} />
          {selected.decision === "reject" ? <>
            <label htmlFor="review-reason">Motivo del rechazo (obligatorio)</label>
            <textarea ref={reasonInput} id="review-reason" autoFocus rows={4} maxLength={1000} value={reason} required
              disabled={busy} aria-invalid={Boolean(error)} aria-describedby="reason-help"
              onChange={(event) => { setReason(event.target.value); setError(""); }} />
            <p id="reason-help" className="catalog-muted">El solicitante recibirá este motivo en AgendaLab y por correo. El cupo quedará libre.</p>
          </> : <p>Si esta es la última aprobación pendiente, la reserva quedará confirmada.</p>}
          {error && <p className="reservation-error" role="alert">{error}</p>}
          <div className="review-actions">
            <button type="button" autoFocus={selected.decision === "approve"} className="catalog-button secondary" disabled={busy} onClick={closeDecision}>Cancelar</button>
            <button type="submit" className="catalog-button" disabled={busy}>
              {busy ? "Registrando…" : selected.decision === "reject" ? "Rechazar solicitud" : "Aprobar solicitud"}
            </button>
          </div>
        </form>}
      </dialog>
      {followUp && <FollowUpDialog {...followUp} onClose={() => {
        setFollowUp(undefined);
        if (trigger.current?.isConnected) trigger.current.focus();
        else heading.current?.focus();
      }} />}
    </section>
  );
}
