"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { QueryFeedback, Tricolor } from "../catalog/catalog-parts";
import { formatReservationDate, formatReservationTimeRange } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";
import { CancellationDialog, type CancellationResult } from "../reservations/cancellation-dialog";
import { OwnFollowUpNotes, type FollowUpNote } from "../reservations/follow-up-note";
import { reservationStatuses } from "../reservations/reservation-status";
import { ReservationQr } from "../reservations/reservation-qr";
import { PracticeDecisionStatus, type PracticeDecision } from "../reservations/practice-decision";

interface Practice {
  id: string;
  laboratoryId: string;
  laboratoryName: string;
  courseGroup?: string | null;
  activityName: string;
  startsAt: string;
  endsAt: string;
  attendees: number | null;
  status: string;
  revision: number;
  canCancel: boolean;
  outcomeReason: string | null;
  practiceDecision?: PracticeDecision | null;
  cancellationType: CancellationResult["cancellationType"] | null;
}

export default function PracticesPage() {
  return <Suspense fallback={<p role="status">Consultando sus prácticas…</p>}><Practices /></Suspense>;
}

function Practices() {
  const { data, error, retry } = useCatalogData<{ upcoming: Practice[]; past: Practice[] }>("me/group-reservations");
  const { data: notes, error: noteError, retry: retryNotes } = useCatalogData<FollowUpNote[]>("me/follow-up");
  const [selected, setSelected] = useState<Practice>();
  const [message, setMessage] = useState("");
  const [cancelled, setCancelled] = useState<Record<string, CancellationResult>>({});
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  const linkedRow = useRef<HTMLTableRowElement>(null);
  const focusedLink = useRef("");
  const search = useSearchParams();
  const link = `${search.get("laboratoryId")}-${search.get("reservationId")}`;
  const practices = data ? [...data.upcoming, ...data.past] : undefined;

  useEffect(() => {
    if (focusedLink.current !== link && linkedRow.current) {
      focusedLink.current = link;
      linkedRow.current.focus();
    }
  }, [data, link]);

  function close(refresh: boolean) {
    setSelected(undefined);
    if (refresh) { retry(); retryNotes(); }
    requestAnimationFrame(() => (trigger.current?.isConnected ? trigger.current : heading.current)?.focus());
  }

  function complete(result: CancellationResult) {
    if (!selected) return;
    setCancelled((items) => ({ ...items, [`${selected.laboratoryId}-${selected.id}`]: result }));
    setSelected(undefined);
    retry();
    if (result.cancellationType === "late") retryNotes();
    setMessage(result.cancellationType === "late"
      ? "La práctica quedó cancelada. La cancelación fue tardía y cuenta como incumplimiento."
      : "La práctica quedó cancelada dentro del plazo.");
    requestAnimationFrame(() => feedback.current?.focus());
  }

  return (
    <>
      <h1 ref={heading} tabIndex={-1}>Mis prácticas</h1>
      <p className="catalog-muted">Consulte y gestione las reservas que hizo para sus grupos.</p>
      <Link href="/catalog" className="catalog-button">Reservar para un grupo</Link>
      <Tricolor />
      <p ref={feedback} tabIndex={-1} role="status" className={message ? "cancellation-success" : "catalog-visually-hidden"}>{message}</p>
      <OwnFollowUpNotes data={notes} error={noteError} retry={retryNotes} />
      {!practices ? <QueryFeedback error={error} retry={retry}>Consultando sus prácticas…</QueryFeedback>
        : practices.length === 0 ? <p className="catalog-card">Todavía no tiene reservas de grupo.</p>
        : (
          <table className="practices-table" aria-label="Reservas de grupo" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Curso o grupo</th>
                <th scope="col" role="columnheader">Actividad y laboratorio</th>
                <th scope="col" role="columnheader">Fecha y hora</th>
                <th scope="col" role="columnheader">Asistentes</th>
                <th scope="col" role="columnheader">Estado</th>
                <th scope="col" role="columnheader">Acciones</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {practices.map((practice) => {
                const key = `${practice.laboratoryId}-${practice.id}`;
                const result = cancelled[key];
                const status = reservationStatuses.get(result?.status ?? practice.status);
                const late = (result?.cancellationType ?? practice.cancellationType) === "late";
                return (
                  <tr key={key} role="row" {...(link === key ? { ref: linkedRow, tabIndex: -1 } : {})}>
                    <td role="cell"><strong>{practice.courseGroup || "Sin curso registrado"}</strong></td>
                    <td role="cell">{practice.activityName}<span className="catalog-muted">{practice.laboratoryName}</span></td>
                    <td role="cell"><time dateTime={practice.startsAt}>{formatReservationDate(practice.startsAt)}</time>
                      <span>{formatReservationTimeRange(practice.startsAt, practice.endsAt)}</span></td>
                    <td role="cell"><span className="practices-mobile-label">Asistentes declarados</span>{practice.attendees ?? "Sin registrar"}</td>
                    <td role="cell"><span className={`badge reservation-status ${status?.tone ?? "neutral"}`}>
                      {late ? "Cancelada · Tardía" : status?.label ?? "Estado sin clasificar"}
                    </span>{practice.outcomeReason && <p className="catalog-muted">Motivo: {practice.outcomeReason}</p>}
                    {practice.practiceDecision && <PracticeDecisionStatus decision={practice.practiceDecision} />}</td>
                    <td role="cell"><div className="reservation-actions practice-actions">
                    {!result && practice.status === "confirmed" && data?.upcoming.includes(practice) &&
                      <ReservationQr key={practice.revision} reservation={practice} />}
                    {practice.canCancel && !result && <button type="button" className="catalog-button secondary"
                      onClick={(event) => { trigger.current = event.currentTarget; setSelected(practice); }}>Cancelar
                      <span className="catalog-visually-hidden"> práctica de {practice.activityName}</span>
                    </button>}</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      {selected && <CancellationDialog reservation={selected} onClose={close} onSuccess={complete} />}
    </>
  );
}
