const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "full", timeZone: "America/Bogota" });
const time = new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" });
const calendarDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
});

export function reservationCalendarDate(value: string) {
  return calendarDate.format(new Date(value));
}

export function formatReservationDate(value: string) {
  return date.format(new Date(value));
}

export function formatReservationTimeRange(startsAt: string, endsAt: string) {
  return time.formatRange(new Date(startsAt), new Date(endsAt));
}

export function formatDateTime(value: string) {
  return `${formatReservationDate(value)}, ${time.format(new Date(value))}`;
}
