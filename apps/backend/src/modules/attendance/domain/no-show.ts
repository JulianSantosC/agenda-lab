export function canConfirmNoShow(reservation: { status: string; endsAt: Date; actualAttendees: number | null }, now: Date) {
  return reservation.status === "confirmed" && reservation.endsAt <= now && (reservation.actualAttendees ?? 0) === 0;
}
