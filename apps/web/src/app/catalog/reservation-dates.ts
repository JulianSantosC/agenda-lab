const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "full", timeZone: "America/Bogota" });
const time = new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" });

export function formatReservationDate(value: string) {
  return date.format(new Date(value));
}

export function formatReservationTimeRange(startsAt: string, endsAt: string) {
  return time.formatRange(new Date(startsAt), new Date(endsAt));
}

export function formatDateTime(value: string) {
  return `${formatReservationDate(value)}, ${time.format(new Date(value))}`;
}
