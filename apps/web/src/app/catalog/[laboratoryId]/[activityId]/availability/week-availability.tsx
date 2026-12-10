"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { type Activity, type Availability, type AvailableSlot, type WaitlistType, activitySummary } from "../../../catalog-api";
import { Breadcrumbs, FollowUpBookingNotice, TrainingBookingNotice, Tricolor } from "../../../catalog-parts";
import { useCatalogData } from "../../../use-catalog-data";
import { ReservationFlow } from "../../../reservation-flow";
import { SlotPicker, useSlotWeek } from "../../../slot-picker";
import { WaitlistJoin } from "../../../waitlist-join";

export function WeekAvailability({ activity, today }: { activity: Activity; today: string }) {
  const calendar = useSlotWeek(today);
  const [selectedSlot, setSelectedSlot] = useState<string>();
  const [reservationSlot, setReservationSlot] = useState<AvailableSlot>();
  const [waitlist, setWaitlist] = useState<{ slot: AvailableSlot & { waitlistType: WaitlistType }; attendees: number }>();
  const [reservationActive, setReservationActive] = useState(false);
  const continueButton = useRef<HTMLButtonElement>(null);
  const slotTrigger = useRef<HTMLButtonElement>(null);
  const [attendees, setAttendees] = useState(activity.minAttendees);
  const [draft, setDraft] = useState(String(activity.minAttendees));
  const [attendeeError, setAttendeeError] = useState("");
  const attendeeInput = useRef<HTMLInputElement>(null);
  const allowWaitlist = !activity.bookingForGroup && !activity.requiresTraining && !activity.isTraining;
  const minimum = allowWaitlist ? 1 : activity.minAttendees;
  const draftCount = Number(draft);
  const validDraft = /^\d+$/.test(draft) && draftCount >= minimum && draftCount <= activity.maxAttendees;
  const { week, end, rangeHeading } = calendar;
  function availabilityPath(count: number) {
    const query = new URLSearchParams({ activityId: activity.id, from: week, to: end, attendees: String(count) });
    if (allowWaitlist) query.set("includeWaitlist", "true");
    if (!activity.bookingForGroup) query.set("includeBookingReasons", "true");
    return `laboratories/${activity.laboratoryId}/availability?${query}`;
  }
  const { data, error, loading, retry } = useCatalogData<Availability>(availabilityPath(attendees));
  const preview = useCatalogData<Availability>(allowWaitlist && validDraft && draftCount >= activity.minAttendees &&
    draftCount !== attendees ? availabilityPath(draftCount) : null);
  const options = draftCount === attendees ? data : preview.data;
  const belowMinimum = validDraft && draftCount < activity.minAttendees;
  const hasWaiting = options?.slots.some((slot) => slot.waitlistType);
  const hasCapacity = options?.slots.some((slot) => !slot.waitlistType && !slot.unavailableReason);
  const waitlistOnly = allowWaitlist && validDraft && (belowMinimum || Boolean(hasWaiting && !hasCapacity));
  const groupSize = draftCount === 1 ? "1 asistente" : `${draftCount} asistentes`;
  const availabilityNotice = !allowWaitlist || !validDraft ? undefined
    : belowMinimum ? `El mínimo es de ${activity.minAttendees} asistentes. Consulte si hay franjas con lista de espera para completar el mínimo.`
    : waitlistOnly ? `Esta semana no hay cupo para ${groupSize}. Puede entrar en lista de espera o consultar otra semana.`
    : hasWaiting ? `Algunas franjas tienen cupo para ${groupSize}. Puede entrar en lista de espera en las franjas que ofrecen esa opción.` : undefined;
  const showResults = !allowWaitlist || (validDraft && draftCount === attendees);
  const activityReason = data?.booking?.activityReason;

  function consult() {
    if (!validDraft) {
      setAttendeeError(`Ingrese un número entero entre ${minimum} y ${activity.maxAttendees}.`);
      attendeeInput.current?.focus();
      return;
    }
    setAttendeeError("");
    setSelectedSlot(undefined);
    setAttendees(draftCount);
    retry();
  }

  function openWaitlist(slot: AvailableSlot, count: number) {
    if (!slot.waitlistType) return;
    setReservationSlot(undefined);
    setWaitlist({ slot: { ...slot, waitlistType: slot.waitlistType }, attendees: count });
  }

  return (
    <>
    <div hidden={reservationActive || Boolean(waitlist)}>
      <Breadcrumbs activity={activity} availability />
      <h1>{activityReason ? activity.name : "Elija una franja"}</h1>
      {activityReason ? <>
        <Tricolor />
        {activityReason === "training_required" ? <TrainingBookingNotice /> :
          <p className="catalog-alert warning" role="status">Esta actividad está inactiva. Consulte otra actividad en el catálogo.</p>}
        <Link className="catalog-button secondary" href="/catalog">Ver otras actividades</Link>
      </> : <>
      <p className="catalog-muted">{activity.name} · {activitySummary(activity)}</p>
      <p className="catalog-muted">{allowWaitlist ? "Para reservar, su grupo debe alcanzar el mínimo y tener cupo para todos."
        : activity.isTraining ? "La solicitud es individual y requiere aprobación del administrador del laboratorio." : "Cada cupo es para una persona."}</p>
      <Tricolor />
      {activity.requiresTraining && !activity.bookingForGroup && <TrainingBookingNotice bookable />}
      {!activity.isTraining && data?.booking?.requiresFollowUpReview && <FollowUpBookingNotice />}
      {!activity.isTraining && <form className={allowWaitlist ? "attendee-form student-slot-search" : "attendee-form"} noValidate onSubmit={(event) => {
        event.preventDefault();
        consult();
      }}>
        <label htmlFor="attendees">{activity.bookingForGroup ? "Número de estudiantes del grupo" : "Número de asistentes"}</label>
        <input
          id="attendees" ref={attendeeInput} type="number" inputMode="numeric" required
          min={minimum} max={activity.maxAttendees} value={draft}
          aria-invalid={attendeeError ? true : undefined}
          aria-describedby={attendeeError ? "attendees-error" : undefined}
          onChange={(event) => { setDraft(event.target.value); setAttendeeError(""); }}
        />
        <button className={allowWaitlist ? "catalog-button slot-search-button" : "catalog-button secondary"} type="submit">
          {waitlistOnly ? "Ver opciones de lista de espera" : "Consultar cupos"}
        </button>
        {attendeeError && <p className="form-error" id="attendees-error" role="alert">{attendeeError}</p>}
      </form>}
      {allowWaitlist && <div role="status" className="slot-search-notice" data-kind={waitlistOnly ? "warning" : undefined}>
        {availabilityNotice}
      </div>}

      {showResults && <SlotPicker calendar={calendar} attendees={attendees} data={data} error={error} loading={loading}
        retry={retry} selectedSlot={selectedSlot} setSelectedSlot={setSelectedSlot} showWaitlist={allowWaitlist}
        onContinue={(slot, trigger) => {
          slotTrigger.current = trigger ?? null;
          if (slot.waitlistType) openWaitlist(slot, attendees);
          else setReservationSlot(slot);
        }}
        continueLabel="Continuar a la reserva" continueButton={continueButton}
        emptyHint={activity.bookingForGroup ? "Cambie el número de estudiantes o consulte otra semana."
          : "Por ahora no hay una próxima fecha habilitada para reservar."}
        emptyAction={<Link className="catalog-button secondary" href="/catalog">Volver al catálogo</Link>} />}
      </>}
    </div>
    {waitlist && <WaitlistJoin activity={activity} {...waitlist} onBack={() => {
      setWaitlist(undefined);
      setSelectedSlot(undefined);
      retry();
      requestAnimationFrame(() => rangeHeading.current?.focus());
    }} />}
    <ReservationFlow activity={activity} slot={reservationSlot} initialAttendees={attendees}
      onWaitlist={openWaitlist} onActiveChange={setReservationActive} onBack={(updatedAttendees, refresh) => {
        setReservationSlot(undefined);
        setReservationActive(false);
        if (activity.bookingForGroup || refresh) {
          setSelectedSlot(undefined);
          if (updatedAttendees !== undefined) {
            setAttendees(updatedAttendees);
            setDraft(String(updatedAttendees));
          }
          retry();
        }
        requestAnimationFrame(() => (refresh ? rangeHeading.current : slotTrigger.current?.isConnected
          ? slotTrigger.current : continueButton.current ?? rangeHeading.current)?.focus());
      }} />
    </>
  );
}
