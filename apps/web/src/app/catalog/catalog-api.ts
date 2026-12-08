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
}

export interface Availability {
  slots: AvailableSlot[];
  nextAvailableDate: string | null;
}

export async function getCatalogData<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`/api/${path}`, { cache: "no-store", signal });
  if (response.ok) return response.json();

  if ([400, 401, 403, 404].includes(response.status)) {
    const { message } = await response.json();
    if (typeof message === "string") throw new Error(message);
    if (Array.isArray(message)) throw new Error(message.join(" "));
  }
  throw new Error("No pudimos completar la consulta. Inténtelo de nuevo.");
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
