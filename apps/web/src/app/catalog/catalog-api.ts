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
  status: keyof typeof waitlistStates;
  acceptsOtherSlot: boolean;
  position: number | null;
}

export interface Availability {
  slots: AvailableSlot[];
  nextAvailableDate: string | null;
}

export async function getCatalogData<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`/api/${path}`, { cache: "no-store", signal });
  if (response.ok) return response.json();

  if ([400, 401, 403, 404].includes(response.status)) {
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

export function activitySummary(activity: Activity): string {
  const duration = activity.durationMinutes;
  const time = duration % 60 === 0
    ? `${duration / 60} ${duration === 60 ? "hora" : "horas"}`
    : `${duration} minutos`;
  const people = activity.minAttendees === activity.maxAttendees
    ? `${activity.minAttendees}`
    : `${activity.minAttendees} a ${activity.maxAttendees}`;
  return `${time} · ${people} ${people === "1" ? "asistente" : "asistentes"}`;
}
