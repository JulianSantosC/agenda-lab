"use client";

import { useEffect, useId, useRef, useState } from "react";
import { QueryFeedback } from "../catalog/catalog-parts";
import { formatReservationDate, formatReservationTimeRange } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";

interface ReservationQrProps {
  id: string;
  laboratoryId: string;
  laboratoryName: string;
  activityName: string;
  startsAt: string;
  endsAt: string;
  attendees: number | null;
}

interface ReservationCredential {
  image: string;
  reference: string | null;
  endsAt: string;
}

export function ReservationQr({ reservation }: { reservation: ReservationQrProps }) {
  const { id, laboratoryId, activityName, laboratoryName, startsAt, endsAt, attendees } = reservation;
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [expired, setExpired] = useState(false);
  const { data, error, retry } = useCatalogData<ReservationCredential>(
    open ? `laboratories/${laboratoryId}/reservations/${id}/qr-credential` : null,
  );

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  useEffect(() => {
    if (!open || !data || expired) return;
    let timer: ReturnType<typeof setTimeout>;
    function checkExpiry(endsAt: string) {
      const expiresIn = Date.parse(endsAt) - Date.now();
      if (expiresIn <= 0) setExpired(true);
      else timer = setTimeout(() => checkExpiry(endsAt), Math.min(expiresIn, 2_147_483_647));
    }
    checkExpiry(data.endsAt);
    return () => clearTimeout(timer);
  }, [open, data, expired]);

  return <>
    <button ref={trigger} type="button" className="catalog-button secondary" onClick={() => { retry(); setOpen(true); }}>
      Ver código QR<span className="catalog-visually-hidden"> de {activityName}</span>
    </button>
    {open && <dialog ref={dialog} className="reservation-dialog reservation-qr" aria-labelledby={title}
      onClose={() => { setOpen(false); trigger.current?.focus(); }}>
      <h2 id={title}>Código QR de ingreso</h2>
      <p><strong>{activityName}</strong><br />{laboratoryName}</p>
      <p><time dateTime={startsAt}>{formatReservationDate(startsAt)}</time> · {formatReservationTimeRange(startsAt, endsAt)}</p>
      {expired ? <p role="status">La franja terminó y el código QR ya venció.</p>
        : data ? <>
          <p>Presente este código al llegar al laboratorio. Es válido hasta que termine la franja.</p>
          {/* The protected credential response contains a generated PNG data URL. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img width={280} height={280} src={data.image} alt={attendees && attendees > 1
            ? `Código QR de ingreso para su grupo de ${attendees} asistentes` : "Código QR de ingreso para su reserva"} />
          {data.reference && <p>Código de referencia <strong>{data.reference}</strong></p>}
          {attendees !== null && attendees > 1 && <p>Este código sirve para los {attendees} asistentes de su reserva.</p>}
        </> : <QueryFeedback error={error} retry={retry}>Consultando el código QR…</QueryFeedback>}
      <div className="reservation-actions">
        <button type="button" autoFocus className="catalog-button secondary" onClick={() => dialog.current?.close()}>Cerrar</button>
      </div>
    </dialog>}
  </>;
}
