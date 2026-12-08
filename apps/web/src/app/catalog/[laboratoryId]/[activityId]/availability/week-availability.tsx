"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { type Activity, type Availability, activitySummary } from "../../../catalog-api";
import { Breadcrumbs, Tricolor } from "../../../catalog-parts";
import { useCatalogData } from "../../../use-catalog-data";
import { ReservationFlow } from "../../../reservation-flow";
import type { AvailableSlot } from "../../../catalog-api";
import { SlotPicker, useSlotWeek } from "../../../slot-picker";

export function WeekAvailability({ activity, today }: { activity: Activity; today: string }) {
  const calendar = useSlotWeek(today);
  const [selectedSlot, setSelectedSlot] = useState<string>();
  const [reservationSlot, setReservationSlot] = useState<AvailableSlot>();
  const [reservationActive, setReservationActive] = useState(false);
  const continueButton = useRef<HTMLButtonElement>(null);
  const [attendees, setAttendees] = useState(activity.minAttendees);
  const [draft, setDraft] = useState(String(activity.minAttendees));
  const [attendeeError, setAttendeeError] = useState("");
  const { week, end, rangeHeading } = calendar;
  const query = new URLSearchParams({ activityId: activity.id, from: week, to: end, attendees: String(attendees) });
  const { data, error, loading, retry } = useCatalogData<Availability>(
    `laboratories/${activity.laboratoryId}/availability?${query}`,
  );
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
        <label htmlFor="attendees">{activity.bookingForGroup ? "Número de estudiantes del grupo" : "Número de asistentes"}</label>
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

      <SlotPicker calendar={calendar} attendees={attendees} data={data} error={error} loading={loading}
        retry={retry} selectedSlot={selectedSlot} setSelectedSlot={setSelectedSlot} onContinue={setReservationSlot}
        continueLabel="Continuar a la reserva" continueButton={continueButton}
        emptyHint={activity.bookingForGroup ? "Cambie el número de estudiantes o consulte otra semana."
          : "Por ahora no hay una próxima fecha habilitada para reservar."}
        emptyAction={<Link className="catalog-button secondary" href="/catalog">Volver al catálogo</Link>} />
    </div>
    <ReservationFlow activity={activity} slot={reservationSlot} initialAttendees={attendees}
      onActiveChange={setReservationActive} onBack={(updatedAttendees) => {
        setReservationSlot(undefined);
        setReservationActive(false);
        if (activity.bookingForGroup) {
          setSelectedSlot(undefined);
          if (updatedAttendees !== undefined) {
            setAttendees(updatedAttendees);
            setDraft(String(updatedAttendees));
          }
          retry();
        }
        requestAnimationFrame(() => (continueButton.current ?? rangeHeading.current)?.focus());
      }} />
    </>
  );
}
