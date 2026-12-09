"use client";

import Link from "next/link";
import { useState } from "react";
import { QueryFeedback } from "../catalog/catalog-parts";
import { formatDateTime } from "../catalog/reservation-dates";
import { useCatalogData } from "../catalog/use-catalog-data";
import "../reservations/reservations.css";

interface Notification {
  id: string;
  laboratoryId: string;
  reservationId: string | null;
  isGroup: boolean;
  createdAt: string;
  message: string;
  read: boolean;
}

interface NotificationList {
  items: Notification[];
  unreadCount: number;
}

export default function NotificationsPage() {
  const { data, error, retry } = useCatalogData<NotificationList>("me/notifications?limit=100");
  // Notifications marked as read during this visit; the list from the server is not reloaded.
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [markingId, setMarkingId] = useState<string>();
  const [markError, setMarkError] = useState("");

  async function markAsRead(id: string) {
    setMarkingId(id);
    setMarkError("");
    try {
      const response = await fetch(`/api/me/notifications/${id}`, { method: "PATCH" });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setMarkError(typeof body.message === "string"
          ? body.message
          : "No pudimos marcar la notificación como leída. Inténtelo de nuevo.");
        return;
      }
      setReadIds((previous) => new Set(previous).add(id));
    } catch {
      setMarkError("No se pudo conectar con AgendaLab. Inténtelo de nuevo.");
    } finally {
      setMarkingId(undefined);
    }
  }

  if (!data) {
    return <>
      <h1>Notificaciones</h1>
      <QueryFeedback error={error} retry={retry}>Consultando sus notificaciones…</QueryFeedback>
    </>;
  }

  const locallyRead = data.items.filter((notice) => !notice.read && readIds.has(notice.id)).length;
  const unreadCount = Math.max(0, data.unreadCount - locallyRead);

  return <>
    <h1>Notificaciones</h1>
    <p role="status">{unreadCount === 0
      ? "No tiene notificaciones sin leer."
      : `Tiene ${unreadCount} ${unreadCount === 1 ? "notificación sin leer" : "notificaciones sin leer"}.`}</p>
    {markError && <div className="catalog-alert"><p role="alert">{markError}</p></div>}
    {data.items.length === 0 ? <p>No tiene notificaciones.</p>
      : <ul className="own-reservation-list">{data.items.map((notice) => {
        const read = notice.read || readIds.has(notice.id);
        return (
          <li key={notice.id} className="catalog-card own-reservation">
            <time dateTime={notice.createdAt}>{formatDateTime(notice.createdAt)}</time>
            {!read && <span className="badge">Sin leer</span>}
            <p>{read ? notice.message : <strong>{notice.message}</strong>}</p>
            {notice.reservationId && <Link
              href={`/${notice.isGroup ? "practices" : "reservations"}?laboratoryId=${notice.laboratoryId}&reservationId=${notice.reservationId}`}>
              {notice.isGroup ? "Ver en Mis prácticas" : "Ver en Mis reservas"}
            </Link>}
            {!read && <button type="button" className="catalog-button secondary" disabled={markingId === notice.id}
              onClick={() => void markAsRead(notice.id)}>Marcar como leída</button>}
          </li>
        );
      })}</ul>}
  </>;
}
