import type { ReservationEmailPayload } from "./reservation-email";

const TIME_ZONE = "America/Bogota";
const LOCALE = "es-CO";

const dateFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
});
const timeFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

// Builds the in-platform notification text (HU-31, HU-32) from the same data used for the email.
// The time format already ends with "p. m." / "a. m.", so the sentences do not add a final period.
export function buildReservationNotificationMessage(payload: ReservationEmailPayload): string {
  const { event, reservation, reason } = payload;
  const startsAt = new Date(reservation.startsAt);
  const activity = reservation.activityName.replace(/\s+/g, " ").trim();
  const when = `${dateFormat.format(startsAt)} a las ${timeFormat.format(startsAt)}`;

  if (event === "confirmed") {
    return `Tu reserva de ${activity} quedó confirmada para el ${when}`;
  }
  if (event === "cancelled_by_user") {
    return `Cancelaste tu reserva de ${activity} del ${when}`;
  }
  const base = `El laboratorio canceló tu reserva de ${activity} del ${when}`;
  return reason ? `${base} Motivo: ${reason}` : base;
}