export interface Activity {
  id: string;
  laboratoryId: string;
  laboratoryName: string;
  name: string;
  description: string | null;
  additionalNote: string | null;
  durationMinutes: number;
  minAttendees: number;
  maxAttendees: number;
  guided: boolean;
  isTraining?: boolean;
  cancellationNoticeMinutes: number;
  rescheduleNoticeMinutes: number;
  requiresTraining: boolean;
  requiresAdminApproval: boolean;
  requiresInstructorEndorsement: boolean;
  bookingForGroup?: boolean;
  providedEquipment: string | null;
  requiredEquipment: string | null;
}

export interface AvailableSlot {
  id: string;
  startsAt: string;
  endsAt: string;
  availableAttendees: number;
  waitlistType?: WaitlistType | null;
  unavailableReason?: "minimum_notice" | "maximum_notice" | "daily_reservation_limit" | "insufficient_capacity";
}

export const waitlistReasons = {
  availability: "Falta de cupo",
  incomplete_minimum: "Mínimo de asistentes incompleto",
};

export type WaitlistType = keyof typeof waitlistReasons;

export const waitlistStates = {
  waiting: "En espera", withdrawn: "Retirada", expired: "Vencida", converted: "Convertida en reserva", rejected: "Rechazada",
};

export interface WaitlistEntry {
  id: string;
  laboratoryId: string;
  laboratoryName: string;
  activityName: string;
  startsAt: string;
  endsAt: string;
  attendees: number | null;
  type: WaitlistType;
  requestedType: WaitlistType;
  status: keyof typeof waitlistStates;
  acceptsOtherSlot: boolean;
  position: number | null;
  assignment: { reservationId: string; timeSlotId: string; startsAt: string; endsAt: string; status: string } | null;
  outcomeReason: string | null;
}

export interface Availability {
  slots: AvailableSlot[];
  nextAvailableDate: string | null;
  booking?: {
    activityReason: "activity_inactive" | "training_required" | null;
    dailyLimit: number | null;
    requiresFollowUpReview: boolean;
  };
}

export async function getCatalogData<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`/api/${path}`, { cache: "no-store", signal });
  if (response.ok) return response.json();

  if ([400, 401, 403, 404, 409].includes(response.status)) {
    const { message } = (await response.json().catch(() => ({}))) ?? {};
    if (typeof message === "string") throw new CatalogRequestError(response.status, message);
    if (Array.isArray(message)) throw new CatalogRequestError(response.status, message.join(" "));
  }
  throw new CatalogRequestError(response.status, "No pudimos completar la consulta. Inténtelo de nuevo.");
}

export class CatalogRequestError extends Error {
  constructor(readonly status: number, message: string, readonly body?: Record<string, unknown>) { super(message); }
}

export async function mutateCatalogData<T>(path: string, options: RequestInit): Promise<T> {
  const response = await fetch(`/api/${path}`, { cache: "no-store", ...options });
  if (response.ok) return response.json();
  const body = (await response.json().catch(() => ({}))) ?? {};
  const { message } = body;
  throw new CatalogRequestError(response.status, Array.isArray(message) ? message.join(" ") :
    typeof message === "string" ? message : "No pudimos completar la solicitud. Inténtelo de nuevo.", body);
}

export function activityPath({ laboratoryId, id }: Activity): string {
  return `/catalog/${laboratoryId}/${id}`;
}

export function trainingCatalogPath({ laboratoryId, id }: Activity): string {
  return `/catalog?${new URLSearchParams({ laboratoryId, trainingFor: id })}`;
}

export function formatActivityMinutes(minutes: number): string {
  if (minutes % 60 === 0) return `${minutes / 60} ${minutes === 60 ? "hora" : "horas"}`;
  return `${minutes} ${minutes === 1 ? "minuto" : "minutos"}`;
}

export function activitySummary(activity: Pick<Activity, "durationMinutes" | "minAttendees" | "maxAttendees">): string {
  const time = formatActivityMinutes(activity.durationMinutes);
  const people = activity.minAttendees === activity.maxAttendees
    ? `${activity.minAttendees}`
    : `${activity.minAttendees} a ${activity.maxAttendees}`;
  return `${time} · ${people} ${people === "1" ? "asistente" : "asistentes"}`;
}
