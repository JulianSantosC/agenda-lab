"use client";

import Link from "next/link";
import { QueryFeedback } from "../catalog/catalog-parts";
import { useCatalogData } from "../catalog/use-catalog-data";
import { formatDateTime } from "../catalog/reservation-dates";
import "../reservations/reservations.css";

interface Notification {
  id: string;
  laboratoryId: string;
  reservationId: string | null;
  isGroup: boolean;
  createdAt: string;
  message: string;
}

export default function NotificationsPage() {
  const { data, error, retry } = useCatalogData<{ items: Notification[] }>("me/notifications?limit=100");
  return <>
    <h1>Notificaciones</h1>
    {!data ? <QueryFeedback error={error} retry={retry}>Consultando sus notificaciones…</QueryFeedback>
      : data.items.length === 0 ? <p>No tiene notificaciones.</p>
        : <ul className="own-reservation-list">{data.items.map((notice) => (
          <li key={notice.id} className="catalog-card own-reservation">
            <time dateTime={notice.createdAt}>{formatDateTime(notice.createdAt)}</time>
            <p>{notice.message}</p>
            {notice.reservationId && <Link href={`/${notice.isGroup ? "practices" : "reservations"}?laboratoryId=${notice.laboratoryId}&reservationId=${notice.reservationId}`}>
              {notice.isGroup ? "Ver en Mis prácticas" : "Ver en Mis reservas"}
            </Link>}
          </li>
        ))}</ul>}
  </>;
}
