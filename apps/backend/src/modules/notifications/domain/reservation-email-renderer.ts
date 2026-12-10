import { buildCalendarEvent } from "./reservation-calendar-event";
import type { ReservationEmailPayload } from "./reservation-email";

export interface RenderOptions {
  organizerEmail: string;
  now: Date;
}

export interface RenderedReservationEmail {
  subject: string;
  text: string;
  html: string;
  calendar?: { method: "REQUEST" | "CANCEL"; content: string };
}

const TIME_ZONE = "America/Bogota";
const LOCALE = "es-CO";

const dateFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const dayMonthFormat = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, day: "numeric", month: "long" });
const timeFormat = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function singleLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function describeDeadline(label: string, iso: string | null, now: Date): string | null {
  if (!iso) return null;
  const deadline = new Date(iso);
  if (deadline.getTime() <= now.getTime()) return `${label}: el plazo ya venció`;
  
  return `${label}: hasta el ${dateFormat.format(deadline)} a las ${timeFormat.format(deadline)}`;
}

interface Row {
  label: string;
  value: string;
}

export function renderReservationEmail(payload: ReservationEmailPayload, options: RenderOptions): RenderedReservationEmail {
  const { event, recipient, reservation, reason, cancellation, rescheduling } = payload;
  const startsAt = new Date(reservation.startsAt);
  const endsAt = new Date(reservation.endsAt);
  const confirmed = event === "confirmed" || (event === "rescheduled" && rescheduling?.pending === false);
  const revision = reservation.calendarRevision ?? 0;

  const reviewLabels = {
    admin_approved: ["Aprobación del laboratorio registrada", "El laboratorio aprobó su solicitud. Aún falta el aval de su docente o monitor."],
    rejected: ["Solicitud rechazada", "El laboratorio rechazó su solicitud de reserva."],
    expired: ["Solicitud vencida", "Su solicitud se canceló porque venció el plazo de aprobación."],
    instructor_approved: ["Aval docente registrado", "Su docente o monitor dio el aval. Aún falta la aprobación del laboratorio."],
    instructor_rejected: ["Solicitud rechazada", "Su docente o monitor rechazó su solicitud de reserva."],
    reminder: ["Recordatorio de su reserva", "Le recordamos su próxima reserva. Si no puede asistir, cancélela a tiempo para no perder su cupo ni tener una inasistencia."],
    waitlist_pending: ["Franja asignada desde la lista de espera", "Se asignó una franja a su solicitud. La reserva está pendiente de aprobación."],
    booking_pending: ["Solicitud de reserva pendiente", "Recibimos su solicitud. La reserva sigue pendiente de confirmación."],
  };

  const review = event in reviewLabels ? reviewLabels[event as keyof typeof reviewLabels] : undefined;
  const headline = rescheduling
    ? rescheduling.pending ? "Cambió la franja de su reserva. La nueva franja está pendiente de aprobación." : "Su reserva quedó reprogramada."
    : review?.[1] ?? (confirmed
    ? "Su reserva quedó confirmada."
    : event === "cancelled_by_lab"
      ? "El laboratorio canceló su reserva."
      : "Su reserva fue cancelada.");
  const subject = singleLine(
    `${rescheduling ? "Reserva reprogramada" : review?.[0] ?? (confirmed ? "Reserva confirmada" : "Reserva cancelada")}: ${reservation.activityName} · ${dayMonthFormat.format(startsAt)}`,
  );

  const rows: Row[] = [
    { label: "Actividad", value: reservation.activityName },
    { label: "Laboratorio", value: `${reservation.laboratoryName} (${reservation.laboratoryLocation})` },
    { label: "Fecha", value: capitalize(dateFormat.format(startsAt)) },
    { label: "Hora", value: `${timeFormat.format(startsAt)} a ${timeFormat.format(endsAt)}` },
  ];
  if (reservation.attendees !== null) rows.push({ label: "Asistentes", value: String(reservation.attendees) });
  rows.push({ label: "Código de referencia", value: reservation.referenceCode });

  const notes: string[] = [];
  if (payload.pendingReviews?.length) notes.push(`La reserva requiere ${payload.pendingReviews.join(" y ")}.`);
  if (rescheduling?.late) notes.push("La reprogramación fue tardía y cuenta como incumplimiento.");
  if (cancellation) {
    notes.push(cancellation.type === "late"
      ? "La cancelación fue tardía y cuenta como incumplimiento."
      : "La cancelación se registró dentro del plazo.");
  }
  if ((!confirmed || rescheduling) && reason) notes.push(`Motivo: ${reason}`);
  if (confirmed || cancellation || event === "reminder" || event === "booking_pending") {
    const cancellationDeadline = describeDeadline("Plazo para cancelar", reservation.cancellationDeadline, options.now);
    const reschedule = describeDeadline("Plazo para reprogramar", reservation.rescheduleDeadline, options.now);
    if (cancellationDeadline) notes.push(cancellationDeadline);
    if (reschedule) notes.push(reschedule);
  }

  const includeCalendar = !review && payload.includeCalendar !== false && cancellation?.includeCalendar !== false;
  const calendarHint = !includeCalendar ? "" : confirmed
    ? rescheduling ? "Adjuntamos el nuevo horario para actualizar su calendario." : "Adjuntamos un archivo de calendario para que agregue la reserva a su agenda."
    : "Adjuntamos la actualización del evento para retirarlo de su calendario.";
  const viewLabel = event === "reminder" ? "Ver o cancelar mi reserva" : "Ver reserva";
  const footer = "Este mensaje es automático. Por favor, no responda a este correo.";
  const greeting = `Hola, ${singleLine(recipient.fullName)}.`;

  const text = [
    greeting,
    "",
    headline,
    "",
    ...rows.map((row) => `${row.label}: ${row.value}`),
    ...(notes.length > 0 ? ["", ...notes] : []),
    "",
    `${viewLabel}: ${reservation.url}`,
    "",
    calendarHint,
    footer,
    "",
  ].join("\n");

  const rowsHtml = rows
    .map(
      (row) =>
        `<tr><td style="padding:6px 16px 6px 0;color:#555555;vertical-align:top;">${escapeHtml(row.label)}</td>` +
        `<td style="padding:6px 0;color:#111111;"><strong>${escapeHtml(row.value)}</strong></td></tr>`,
    )
    .join("");
  const notesHtml = notes.map((note) => `<p style="margin:0 0 8px;">${escapeHtml(note)}</p>`).join("");

  const html =
    `<!doctype html><html lang="es-CO"><body style="margin:0;padding:24px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111111;">` +
    `<div style="max-width:560px;margin:0 auto;background:#ffffff;padding:24px;border-radius:8px;">` +
    `<p style="margin:0 0 16px;">${escapeHtml(greeting)}</p>` +
    `<h1 style="margin:0 0 16px;font-size:20px;">${escapeHtml(headline)}</h1>` +
    `<table role="presentation" style="border-collapse:collapse;margin:0 0 16px;">${rowsHtml}</table>` +
    notesHtml +
    `<p style="margin:16px 0;"><a href="${escapeHtml(reservation.url)}" style="color:#1a56db;">${escapeHtml(viewLabel)}</a></p>` +
    `<p style="margin:0 0 8px;color:#555555;font-size:13px;">${escapeHtml(calendarHint)}</p>` +
    `<p style="margin:0;color:#555555;font-size:13px;">${escapeHtml(footer)}</p>` +
    `</div></body></html>`;

  if (!includeCalendar) return { subject, text, html };

  const method = confirmed ? "REQUEST" : "CANCEL";
  const calendarContent = buildCalendarEvent({
    method,
    uid: reservation.calendarUid,
    sequence: rescheduling?.pending ? 2 * revision - 1 : 2 * revision + (confirmed ? 0 : 1),
    summary: `${reservation.activityName} · ${reservation.laboratoryName}`,
    location: `${reservation.laboratoryName}, ${reservation.laboratoryLocation}`,
    description: `Código de referencia: ${reservation.referenceCode}\n${reservation.url}`,
    startsAt: rescheduling?.pending ? new Date(rescheduling.previousStartsAt) : startsAt,
    endsAt: rescheduling?.pending ? new Date(rescheduling.previousEndsAt) : endsAt,
    stamp: options.now,
    organizer: { name: "AgendaLab", email: options.organizerEmail },
    attendee: { name: singleLine(recipient.fullName), email: recipient.email },
  });

  return { subject, text, html, calendar: { method, content: calendarContent } };
}
