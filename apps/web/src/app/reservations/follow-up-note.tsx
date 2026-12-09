"use client";

import { useEffect, useRef } from "react";
import { QueryFeedback } from "../catalog/catalog-parts";
import { formatDateTime } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";

const originLabels = {
  late_cancellation: "Cancelación tardía",
  late_reschedule: "Reprogramación tardía",
  no_show: "Inasistencia confirmada",
};

export interface FollowUpNote {
  id: string;
  laboratoryId: string;
  laboratoryName: string;
  createdAt: string;
  remainingReviews: number;
  origins: { type: keyof typeof originLabels; reservationId: string; reservationReference: string | null; occurredAt: string }[];
}

export function remainingReviewsLabel(count: number) {
  return count === 1 ? "1 revisión pendiente" : `${count} revisiones pendientes`;
}

function FollowUpDetails({ note }: { note: FollowUpNote }) {
  const { remainingReviews, origins } = note;
  return <>
    <p>{note.laboratoryName} · Registrada el <time dateTime={note.createdAt}>{formatDateTime(note.createdAt)}</time></p>
    {remainingReviews > 0 ? <>
      <p><strong>{remainingReviewsLabel(remainingReviews)}</strong></p>
      <p>El laboratorio puede aprobar o rechazar las reservas asignadas. La nota sigue vigente hasta completar las revisiones.</p>
    </> : <p><strong>Seguimiento completado</strong></p>}
    {origins.length > 0 && <>
      <p>Incumplimientos que originaron la nota</p>
      <ul>
        {origins.map(({ type, reservationId, reservationReference, occurredAt }, index) =>
          <li key={`${reservationId}-${index}`}>{originLabels[type]} · <time dateTime={occurredAt}>{formatDateTime(occurredAt)}</time>
            {reservationReference && <> · Reserva {reservationReference}</>}</li>
        )}
      </ul>
    </>}
  </>;
}

export function OwnFollowUpNotes({ data, error, retry }: { data?: FollowUpNote[]; error?: string; retry: () => void }) {
  if (error) return <QueryFeedback error={`No pudimos consultar sus notas de seguimiento. ${error}`} retry={retry}>
    Consultando el seguimiento…
  </QueryFeedback>;
  return data?.map((note) => (
    <section className={`catalog-alert follow-up-note${note.remainingReviews > 0 ? " warning" : ""}`}
      key={note.laboratoryId} aria-labelledby={`follow-up-${note.laboratoryId}`}>
      <h2 id={`follow-up-${note.laboratoryId}`}>Nota de seguimiento</h2>
      <FollowUpDetails note={note} />
    </section>
  ));
}

export function FollowUpDialog({ laboratoryId, userId, responsibleName, noteId, onClose }: {
  laboratoryId: string; userId: string; responsibleName: string; noteId?: string; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { data, error, retry } = useCatalogData<{ note: FollowUpNote | null }>(
    `laboratories/${laboratoryId}/users/${userId}/follow-up${noteId ? `?${new URLSearchParams({ noteId })}` : ""}`,
  );

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    heading.current?.focus();
  }, []);

  function close() {
    dialog.current?.close();
    onClose();
  }

  return (
    <dialog ref={dialog} className="reservation-dialog follow-up-note" aria-labelledby="follow-up-dialog-title"
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <h2 ref={heading} tabIndex={-1} id="follow-up-dialog-title">Nota de seguimiento</h2>
      <p>{responsibleName}</p>
      {!data ? <QueryFeedback error={error} retry={retry}>Consultando la nota de seguimiento…</QueryFeedback>
        : data.note ? <FollowUpDetails note={data.note} /> : <p>Esta persona todavía no tiene una nota de seguimiento en el laboratorio.</p>}
      <div className="reservation-actions">
        <button type="button" className="catalog-button secondary" onClick={close}>Cerrar</button>
      </div>
    </dialog>
  );
}
