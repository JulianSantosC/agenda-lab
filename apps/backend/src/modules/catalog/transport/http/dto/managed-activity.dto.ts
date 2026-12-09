import { BadRequestException } from "@nestjs/common";
import { validateIds } from "../../../../reservations/transport/reservation.controller";

export function parseManagedActivity(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new BadRequestException("Ingrese los datos de la actividad.");
  const body = input as Record<string, unknown>;

  function text(value: unknown, label: string, required: true): string;
  function text(value: unknown, label: string, required?: false): string | null;
  function text(value: unknown, label: string, required = false) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (!required && (value == null || typeof value === "string")) return null;
    throw new BadRequestException(`Ingrese ${label}.`);
  }

  function integer(value: unknown, label: string) {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 32767) {
      throw new BadRequestException(`Ingrese ${label} como un número entero entre 1 y 32.767.`);
    }
    return value;
  }

  function flag(value: unknown, label: string) {
    if (typeof value !== "boolean") throw new BadRequestException(`Indique ${label}.`);
    return value;
  }

  const requiresInstructorEndorsement = flag(body.requiresInstructorEndorsement, "si exige aval docente");
  const instructorId = requiresInstructorEndorsement ? text(body.instructorId, "el docente o monitor", true) : null;
  if (instructorId) validateIds(instructorId);
  return {
    settings: {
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
      requiresAdminApproval: flag(body.requiresAdminApproval, "si exige aprobación del administrador"),
      requiresInstructorEndorsement,
      instructorId,
      active: flag(body.active, "el estado de la actividad"),
    },
    revision: body.revision == null ? undefined : integer(body.revision, "la versión de la actividad"),
    confirmation: typeof body.confirmation === "string" ? body.confirmation : undefined,
  };
}
