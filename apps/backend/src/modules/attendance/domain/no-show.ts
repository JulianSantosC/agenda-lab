export function canConfirmNoShow(reservation: { status: string; endsAt: Date; actualAttendees: number | null }, now: Date) {
  const eligible = reservation.status === "confirmed" || reservation.status === "completed" && reservation.actualAttendees === 0;
  return eligible && reservation.endsAt <= now && (reservation.actualAttendees ?? 0) === 0;
}
