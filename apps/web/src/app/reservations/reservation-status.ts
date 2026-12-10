export const reservationStatuses = new Map<string, { label: string; tone: string; description: string }>([
  ["pending_approval", { label: "Pendiente de aprobación", tone: "warning", description: "Su solicitud está en revisión." }],
  ["pending_training_approval", { label: "Pendiente de aprobación de capacitación", tone: "warning", description: "Está pendiente la aprobación relacionada con la capacitación." }],
  ["pending_spot_availability", { label: "Pendiente de cupo", tone: "warning", description: "Aún se está a la espera de cupo." }],
  ["confirmed", { label: "Confirmada", tone: "success", description: "Su cupo está confirmado." }],
  ["in_progress", { label: "En curso", tone: "", description: "La reserva está en curso." }],
  ["completed", { label: "Finalizada", tone: "neutral", description: "La reserva terminó y se registró como finalizada." }],
  ["cancelled_by_user", { label: "Cancelada por usted", tone: "neutral", description: "Usted canceló la reserva." }],
  ["cancelled_by_lab", { label: "Cancelada por el laboratorio", tone: "neutral", description: "El laboratorio canceló la reserva." }],
  ["rejected", { label: "Rechazada", tone: "error", description: "La solicitud de reserva fue rechazada." }],
  ["no_show", { label: "Inasistencia", tone: "error", description: "El laboratorio registró una inasistencia." }],
  ["expired", { label: "Vencida", tone: "neutral", description: "Terminó el plazo de aprobación de la solicitud." }],
]);
