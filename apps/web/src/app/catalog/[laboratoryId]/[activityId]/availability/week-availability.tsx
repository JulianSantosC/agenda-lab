"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { type Activity, type Availability, activitySummary } from "../../../catalog-api";
import { Breadcrumbs, QueryFeedback, Tricolor } from "../../../catalog-parts";
import { useCatalogData } from "../../../use-catalog-data";
import { ReservationFlow } from "../../../reservation-flow";
import type { AvailableSlot } from "../../../catalog-api";

const bogota = "America/Bogota";
const localDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: bogota, year: "numeric", month: "2-digit", day: "2-digit",
});
const longDate = new Intl.DateTimeFormat("es-CO", { dateStyle: "full", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("es-CO", { month: "short", day: "numeric", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("es-CO", { weekday: "short", day: "numeric", timeZone: "UTC" });
const dayHeading = new Intl.DateTimeFormat("es-CO", {
  weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
});
const time = new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", timeZone: bogota });

function calendarDate(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

function shiftDate(value: string, days: number): string {
  const shifted = calendarDate(value);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function monday(value: string): string {
  return shiftDate(value, -((calendarDate(value).getUTCDay() + 6) % 7));
}

function slotsForDay(data: Availability, date: string) {
  return data.slots.filter((slot) => localDate.format(new Date(slot.startsAt)) === date);
}

export function WeekAvailability({ activity, today }: { activity: Activity; today: string }) {
  const initialWeek = monday(today);
  const [week, setWeek] = useState(initialWeek);
  const [preferredDay, setPreferredDay] = useState(today);
  const [selectedSlot, setSelectedSlot] = useState<string>();
  const [reservationSlot, setReservationSlot] = useState<AvailableSlot>();
  const [reservationActive, setReservationActive] = useState(false);
  const continueButton = useRef<HTMLButtonElement>(null);
  const [attendees, setAttendees] = useState(activity.minAttendees);
  const [draft, setDraft] = useState(String(activity.minAttendees));
  const [attendeeError, setAttendeeError] = useState("");
  const rangeHeading = useRef<HTMLHeadingElement>(null);
  const end = shiftDate(week, 7);
  const query = new URLSearchParams({ activityId: activity.id, from: week, to: end, attendees: String(attendees) });
  const { data, error, loading, retry } = useCatalogData<Availability>(
    `laboratories/${activity.laboratoryId}/availability?${query}`,
  );
  const days = Array.from({ length: 7 }, (_, offset) => shiftDate(week, offset));
  const availableDay = data?.slots[0] ? localDate.format(new Date(data.slots[0].startsAt)) : undefined;
  const activeDay = data && slotsForDay(data, preferredDay).length > 0 ? preferredDay : availableDay;
  const selection = data?.slots.find(({ id }) => id === selectedSlot);

  function showWeek(start: string, day = start) {
    setWeek(start);
    setPreferredDay(day);
    setSelectedSlot(undefined);
    retry();
  }

  return (
    <>
    <div hidden={reservationActive}>
      <Breadcrumbs activity={activity} availability />
      <h1>Elija una franja</h1>
      <p className="catalog-muted">{activity.name} · {activitySummary(activity)}</p>
      <p className="catalog-muted">Cada cupo es 1 persona. Si quedan 4 cupos, pueden reservar 4 personas más.</p>
      <Tricolor />
      <form className="attendee-form" noValidate onSubmit={(event) => {
        event.preventDefault();
        const value = Number(draft);
        if (!/^\d+$/.test(draft) || value < activity.minAttendees || value > activity.maxAttendees) {
          setAttendeeError(`Ingrese un número entero entre ${activity.minAttendees} y ${activity.maxAttendees}.`);
          event.currentTarget.querySelector("input")?.focus();
          return;
        }
        setAttendeeError("");
        setSelectedSlot(undefined);
        setAttendees(value);
        retry();
      }}>
        <label htmlFor="attendees">Número de asistentes</label>
        <input
          id="attendees" type="number" inputMode="numeric" required
          min={activity.minAttendees} max={activity.maxAttendees} value={draft}
          aria-invalid={attendeeError ? true : undefined}
          aria-describedby={attendeeError ? "attendees-error" : undefined}
          onChange={(event) => { setDraft(event.target.value); setAttendeeError(""); }}
        />
        <button className="catalog-button secondary" type="submit">Consultar cupos</button>
        {attendeeError && <p className="form-error" id="attendees-error" role="alert">{attendeeError}</p>}
      </form>

      <div className="week-controls" role="group" aria-label="Semana de consulta">
        <button className="week-arrow" type="button" aria-label="Semana anterior" disabled={week === initialWeek}
          onClick={() => {
            const previous = shiftDate(week, -7);
            showWeek(previous);
            if (previous === initialWeek) rangeHeading.current?.focus();
          }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/previous.svg" alt="" width="18" height="18" />
        </button>
        <h2 ref={rangeHeading} tabIndex={-1}>
          {shortDate.formatRange(calendarDate(week), calendarDate(shiftDate(end, -1)))} {calendarDate(week).getUTCFullYear()}
        </h2>
        <button className="week-arrow" type="button" aria-label="Semana siguiente" onClick={() => showWeek(end)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/next.svg" alt="" width="18" height="18" />
        </button>
      </div>

      {activeDay && data ? (
        <>
          <div className="day-selector" role="group" aria-label="Días de la semana">
            {days.map((day) => {
              const available = slotsForDay(data, day).length > 0;
              return (
                <button key={day} type="button" aria-label={longDate.format(calendarDate(day))}
                  aria-pressed={day === activeDay} disabled={!available}
                  onClick={() => { setPreferredDay(day); setSelectedSlot(undefined); }}>
                  {weekday.format(calendarDate(day))}
                </button>
              );
            })}
          </div>
          <section className="slot-calendar" aria-labelledby="available-slots">
            <h2 id="available-slots" className="catalog-visually-hidden">Franjas disponibles</h2>
            <p className="catalog-visually-hidden" role="status">
              Franjas para {attendees} {attendees === 1 ? "asistente" : "asistentes"}.
            </p>
            {days.map((day, index) => {
              const slots = slotsForDay(data, day);
              if (index > 4 && !slots.length) return null;
              return (
                <section className={`day-panel catalog-card${day === activeDay ? " active-day" : ""}`} key={day}>
                  <h3 aria-label={longDate.format(calendarDate(day))}>{dayHeading.format(calendarDate(day))}</h3>
                  {slots.length === 0 ? <p className="catalog-muted">Sin franjas disponibles</p> : (
                    <ul className="slot-list">
                      {slots.map((slot) => (
                        <li key={slot.id}>
                          <button type="button" className="available-slot" aria-pressed={selectedSlot === slot.id}
                            onClick={() => setSelectedSlot(slot.id)}>
                            <strong>{time.formatRange(new Date(slot.startsAt), new Date(slot.endsAt))}</strong>
                            <span>
                              {selectedSlot === slot.id && "Seleccionada · "}
                              {slot.availableAttendees === 1 ? "Queda 1 cupo" : `Quedan ${slot.availableAttendees} cupos`}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </section>
          {selection && (
            <div className="catalog-card slot-selection">
              <div role="status">
              <p className="catalog-muted">Franja seleccionada</p>
              <strong>
                {longDate.format(calendarDate(localDate.format(new Date(selection.startsAt))))} ·{" "}
                {time.formatRange(new Date(selection.startsAt), new Date(selection.endsAt))}
              </strong>
              </div>
              <button className="catalog-button" ref={continueButton} type="button"
                onClick={() => setReservationSlot(selection)}>Continuar a la reserva</button>
            </div>
          )}
        </>
      ) : data ? (
        <section className="catalog-card empty-week" aria-labelledby="empty-week-heading">
          <span className="empty-icon">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/availability/calendar-empty.svg" alt="" width="34" height="34" />
          </span>
          <div role="status">
            <h2 id="empty-week-heading">No hay franjas disponibles esta semana</h2>
            <p className="catalog-muted">
              {attendees === 1 ? "No encontramos franjas para 1 asistente." : `No encontramos franjas para ${attendees} asistentes.`}
            </p>
            <p className="next-availability">
              {data.nextAvailableDate
                ? <>Próxima fecha con disponibilidad. <strong>{longDate.format(calendarDate(data.nextAvailableDate))}</strong></>
                : "Por ahora no hay una próxima fecha habilitada para reservar."}
            </p>
          </div>
          <div className="empty-actions">
            {data.nextAvailableDate && (
              <button type="button" className="catalog-button" onClick={() => {
                const date = data.nextAvailableDate!;
                showWeek(monday(date), date);
                rangeHeading.current?.focus();
              }}>
                Ver franjas del {shortDate.format(calendarDate(data.nextAvailableDate))}
              </button>
            )}
            <Link className="catalog-button secondary" href="/catalog">Volver al catálogo</Link>
          </div>
        </section>
      ) : (
        <QueryFeedback error={error} retry={retry}>{loading && "Consultando franjas disponibles…"}</QueryFeedback>
      )}
    </div>
    <ReservationFlow activity={activity} slot={reservationSlot} initialAttendees={attendees}
      onActiveChange={setReservationActive} onBack={() => {
        setReservationSlot(undefined);
        setReservationActive(false);
        requestAnimationFrame(() => (continueButton.current ?? rangeHeading.current)?.focus());
      }} />
    </>
  );
}
