"use client";

import { type ReactNode, type Ref, useId, useRef, useState } from "react";
import Link from "next/link";
import { type Availability, type AvailableSlot, waitlistReasons } from "./catalog-api";
import { QueryFeedback } from "./catalog-parts";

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

function slotsForDay(data: { slots: AvailableSlot[] }, date: string) {
  return data.slots.filter((slot) => localDate.format(new Date(slot.startsAt)) === date);
}

function capacityLabel(attendees: number, insufficient = false) {
  if (attendees === 0) return "No quedan cupos";
  const label = attendees === 1 ? "queda 1 cupo" : `quedan ${attendees} cupos`;
  return insufficient ? `Solo ${label}` : label[0].toUpperCase() + label.slice(1);
}

function unavailableSlotMessage(reason: NonNullable<AvailableSlot["unavailableReason"]>, dailyLimit?: number | null) {
  switch (reason) {
    case "minimum_notice": return "Anticipación mínima vencida. Elija una franja más tarde.";
    case "maximum_notice": return "Aún es muy pronto para reservar. Vuelva a consultar más adelante.";
    case "daily_reservation_limit": return dailyLimit === 1 ? "Ya alcanzó el límite de 1 reserva para este día."
      : dailyLimit ? `Ya alcanzó el límite de ${dailyLimit} reservas para este día.` : "Ya alcanzó su límite de reservas para este día.";
    case "insufficient_capacity": return "La franja no tiene cupo para este número de asistentes. Cambie la cantidad o elija otra franja.";
  }
}

export function useSlotWeek(today: string) {
  const initialWeek = monday(today);
  const [week, setWeek] = useState(initialWeek);
  const [preferredDay, setPreferredDay] = useState(today);
  const rangeHeading = useRef<HTMLHeadingElement>(null);
  const end = shiftDate(week, 7);

  function showWeek(start: string, day = start) {
    setWeek(start);
    setPreferredDay(day);
  }

  return { week, initialWeek, end, preferredDay, setPreferredDay, showWeek, rangeHeading };
}

export function SlotPicker({ calendar, attendees, data, error, loading, retry, selectedSlot, setSelectedSlot,
  onContinue, continueLabel, continueButton, disabled = false, emptyHint, emptyAction, showWaitlist = false }: {
  calendar: ReturnType<typeof useSlotWeek>;
  attendees: number;
  data?: Pick<Availability, "slots"> & Partial<Omit<Availability, "slots">>;
  error?: string;
  loading: boolean;
  retry: () => void;
  selectedSlot: string | undefined;
  setSelectedSlot: (id: string | undefined) => void;
  onContinue: (slot: AvailableSlot, trigger?: HTMLButtonElement) => void;
  continueLabel: string;
  continueButton?: Ref<HTMLButtonElement>;
  disabled?: boolean;
  emptyHint?: string;
  emptyAction?: ReactNode;
  showWaitlist?: boolean;
}) {
  const { week, end, initialWeek, preferredDay, setPreferredDay, rangeHeading } = calendar;
  const slotsHeadingId = useId();
  const emptyHeadingId = useId();
  const days = Array.from({ length: 7 }, (_, offset) => shiftDate(week, offset));
  const availableDay = data?.slots[0] ? localDate.format(new Date(data.slots[0].startsAt)) : undefined;
  const activeDay = data && slotsForDay(data, preferredDay).length > 0 ? preferredDay : availableDay;
  const selection = data?.slots.find(({ id }) => id === selectedSlot);
  const reachedDailyLimit = data?.slots.some((slot) => slot.unavailableReason === "daily_reservation_limit");

  function showWeek(start: string, day = start) {
    calendar.showWeek(start, day);
    setSelectedSlot(undefined);
  }

  const nextDate = data?.nextAvailableDate;
  const nextDateButton = nextDate && (
    <button type="button" className="catalog-button" disabled={disabled} onClick={() => {
      showWeek(monday(nextDate), nextDate);
      rangeHeading.current?.focus();
    }}>
      Ver franjas del {shortDate.format(calendarDate(nextDate))}
    </button>
  );

  return (
    <>
      <div className="week-controls" role="group" aria-label="Semana de consulta">
        <button className="week-arrow" type="button" aria-label="Semana anterior" disabled={disabled || week === initialWeek}
          onClick={() => {
            const previous = shiftDate(week, -7);
            showWeek(previous);
            if (previous === initialWeek) rangeHeading.current?.focus();
          }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/previous.svg" alt="" width="18" height="18" />
        </button>
        <h2 ref={rangeHeading} tabIndex={-1} aria-live="polite">
          {shortDate.formatRange(calendarDate(week), calendarDate(shiftDate(end, -1)))} {calendarDate(week).getUTCFullYear()}
        </h2>
        <button className="week-arrow" type="button" aria-label="Semana siguiente" disabled={disabled} onClick={() => showWeek(end)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/availability/next.svg" alt="" width="18" height="18" />
        </button>
      </div>

      {activeDay && data ? (
        <>
          {reachedDailyLimit && <div className="catalog-alert warning">
            <p role="status">Alcanzó el límite diario en algunas franjas. Elija otro día o revise si puede cancelar una reserva o retirar una solicitud en espera.</p>
            <Link className="catalog-button secondary" href="/reservations">Ir a Mis reservas</Link>
          </div>}
          <div className="day-selector" role="group" aria-label="Días de la semana">
            {days.map((day) => {
              const available = slotsForDay(data, day).length > 0;
              return (
                <button key={day} type="button" aria-label={longDate.format(calendarDate(day))}
                  aria-pressed={day === activeDay} disabled={disabled || !available}
                  onClick={() => { setPreferredDay(day); setSelectedSlot(undefined); }}>
                  {weekday.format(calendarDate(day))}
                </button>
              );
            })}
          </div>
          <section className="slot-calendar" aria-labelledby={slotsHeadingId}>
            <h2 id={slotsHeadingId} className="catalog-visually-hidden">Franjas disponibles</h2>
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
                          {slot.unavailableReason ? <div className="available-slot unavailable-slot">
                            <strong>{time.formatRange(new Date(slot.startsAt), new Date(slot.endsAt))}</strong>
                            <span>{unavailableSlotMessage(slot.unavailableReason, data.booking?.dailyLimit)}</span>
                          </div> :
                          <button type="button" className={slot.waitlistType ? "available-slot waitlist-slot" : "available-slot"}
                            disabled={disabled} aria-pressed={showWaitlist ? undefined : selectedSlot === slot.id}
                            onClick={(event) => {
                              if (showWaitlist) onContinue(slot, event.currentTarget);
                              else setSelectedSlot(slot.id);
                            }}>
                            <strong>{time.formatRange(new Date(slot.startsAt), new Date(slot.endsAt))}</strong>
                            <span>
                              {selectedSlot === slot.id && "Seleccionada · "}
                              {slot.waitlistType === "incomplete_minimum" ? waitlistReasons[slot.waitlistType] :
                                capacityLabel(slot.availableAttendees, slot.waitlistType === "availability")}
                            </span>
                            {showWaitlist && <span className="slot-next-action">
                              {slot.waitlistType ? "Entrar en lista de espera" : "Reservar esta franja"}
                              <span aria-hidden="true"> →</span>
                            </span>}
                          </button>}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </section>
          {nextDateButton && <div className="slot-alternative">{nextDateButton}</div>}
          {selection && !selection.unavailableReason && (
            <div className="catalog-card slot-selection">
              <div role="status">
              <p className="catalog-muted">Franja seleccionada</p>
              <strong>
                {longDate.format(calendarDate(localDate.format(new Date(selection.startsAt))))} ·{" "}
                {time.formatRange(new Date(selection.startsAt), new Date(selection.endsAt))}
              </strong>
              </div>
              <button className="catalog-button" ref={continueButton} type="button"
                disabled={disabled} onClick={() => onContinue(selection)}>{selection.waitlistType ? "Continuar a la lista de espera" : continueLabel}</button>
            </div>
          )}
        </>
      ) : data ? (
        <section className="catalog-card empty-week" aria-labelledby={emptyHeadingId}>
          <span className="empty-icon">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/availability/calendar-empty.svg" alt="" width="34" height="34" />
          </span>
          <div role="status">
            <h2 id={emptyHeadingId}>{showWaitlist ? "No encontramos franjas para reservar o entrar en espera esta semana" :
              "No hay franjas disponibles esta semana"}</h2>
            <p className="catalog-muted">
              {attendees === 1 ? "No encontramos franjas para 1 asistente." : `No encontramos franjas para ${attendees} asistentes.`}
            </p>
            {(data.nextAvailableDate || emptyHint) && <p className="next-availability">
              {data.nextAvailableDate
                ? <>{showWaitlist ? "Próxima fecha con opciones." : "Próxima fecha con disponibilidad."} <strong>{longDate.format(calendarDate(data.nextAvailableDate))}</strong></>
                : emptyHint}
            </p>}
          </div>
          {(data.nextAvailableDate || emptyAction) && <div className="empty-actions">
            {nextDateButton}
            {emptyAction}
          </div>}
        </section>
      ) : (
        <QueryFeedback error={error} retry={retry}>{loading && "Consultando franjas disponibles…"}</QueryFeedback>
      )}
    </>
  );
}
