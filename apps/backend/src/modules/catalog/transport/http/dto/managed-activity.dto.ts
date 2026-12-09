import { BadRequestException } from "@nestjs/common";
import type { ActivityType } from "../../../domain/entities/managed-activity";
import { validateIds } from "../../../../reservations/transport/reservation.controller";

export function parseManagedActivity(input: unknown, updating = false) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new BadRequestException("Ingrese los datos de la actividad.");
  const body = input as Record<string, unknown>;

  function text(value: unknown, label: string, required: true): string;
  function text(value: unknown, label: string, required?: false): string | null;
  function text(value: unknown, label: string, required = false) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (!required && (value == null || typeof value === "string")) return null;
    throw new BadRequestException(`Ingrese ${label}.`);
  }

  function integer(value: unknown, label: string, min = 1, max = 32767) {
    if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
      throw new BadRequestException(`Ingrese ${label} como un número entero entre ${min} y ${max.toLocaleString("es-CO")}.`);
    }
    return value;
  }

  function flag(value: unknown, label: string) {
    if (typeof value !== "boolean") throw new BadRequestException(`Indique ${label}.`);
    return value;
  }

  const type = body.type;
  if (type !== undefined && type !== "normal" && type !== "training") {
    throw new BadRequestException("Seleccione un tipo de actividad válido.");
  }
  const trainingForActivityId = body.trainingForActivityId === undefined ? undefined : text(body.trainingForActivityId, "la actividad asociada");
  if (trainingForActivityId) validateIds(trainingForActivityId);
  const requiresInstructorEndorsement = flag(body.requiresInstructorEndorsement, "si exige aval docente");
  const instructorId = requiresInstructorEndorsement ? text(body.instructorId, "el docente o monitor", true) : null;
  if (instructorId) validateIds(instructorId);
  return {
    settings: {
      type: type as ActivityType | undefined,
      trainingForActivityId,
      name: text(body.name, "el nombre", true),
      description: text(body.description, "la descripción", true),
      additionalNote: text(body.additionalNote, "las notas"),
      providedEquipment: text(body.providedEquipment, "los elementos que proporciona el laboratorio"),
      requiredEquipment: text(body.requiredEquipment, "los elementos que debe traer"),
      durationMinutes: integer(body.durationMinutes, "la duración"),
      minAttendees: integer(body.minAttendees ?? 1, "el mínimo de asistentes"),
      maxAttendees: integer(body.maxAttendees, "el máximo de asistentes"),
      guided: flag(body.guided, "si la práctica es guiada"),
      requiresTraining: flag(body.requiresTraining, "si exige capacitación"),
      minBookingNoticeMinutes: body.minBookingNoticeMinutes === undefined ? undefined : integer(body.minBookingNoticeMinutes, "la anticipación mínima", 0, 2147483647),
      maxBookingNoticeMinutes: body.maxBookingNoticeMinutes === undefined ? undefined : integer(body.maxBookingNoticeMinutes, "la anticipación máxima", 0, 2147483647),
      cancellationNoticeMinutes: body.cancellationNoticeMinutes === undefined ? undefined : integer(body.cancellationNoticeMinutes, "el plazo de cancelación", 0, 2147483647),
      rescheduleNoticeMinutes: body.rescheduleNoticeMinutes === undefined ? undefined : integer(body.rescheduleNoticeMinutes, "el plazo de reprogramación", 0, 2147483647),
      maxUsesPerSlot: body.maxUsesPerSlot === undefined ? undefined : integer(body.maxUsesPerSlot, "el límite por franja"),
      requiresAdminApproval: flag(!updating && body.requiresAdminApproval === undefined ? false : body.requiresAdminApproval, "si exige aprobación del administrador"),
      requiresInstructorEndorsement,
      instructorId,
      active: flag(body.active, "el estado de la actividad"),
    },
    revision: body.revision == null ? undefined : integer(body.revision, "la versión de la actividad"),
    confirmation: typeof body.confirmation === "string" ? body.confirmation : undefined,
  };
}
