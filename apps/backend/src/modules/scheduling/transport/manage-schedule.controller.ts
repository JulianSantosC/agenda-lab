import { BadRequestException, Body, Controller, Get, Param, Patch, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { isDatabaseIdentifier } from "../../../infrastructure/database/database-identifier";
import { InstitutionalAccessGuard, type InstitutionalRequest } from "../../identity/transport/student-access.guard";
import { ManageScheduleService, type ScheduleUpdate } from "../domain/manage-schedule.service";

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new BadRequestException("Ingrese una configuración válida.");
  return value as Record<string, unknown>;
}

function integer(value: unknown, min: number, max: number, message: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) throw new BadRequestException(message);
  return value;
}

function reason(value: unknown) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 500) {
    throw new BadRequestException("Escriba un motivo de hasta 500 caracteres.");
  }
  return value.trim();
}

function parseSchedule(value: unknown): ScheduleUpdate {
  const body = object(value);
  if (!Array.isArray(body.blocks) || body.blocks.length > 336 || !Array.isArray(body.exceptions) || body.exceptions.length > 1000) {
    throw new BadRequestException("Ingrese hasta 336 bloques y 1000 excepciones por actividad.");
  }
  const blocks = body.blocks.map((value: unknown) => {
    const { days, start, end } = object(value);
    if (!Array.isArray(days) || !days.length || days.length > 7 || new Set(days).size !== days.length) {
      throw new BadRequestException("Seleccione al menos un día por bloque.");
    }
    return {
      days: days.map((day) => integer(day, 1, 7, "Seleccione días de la semana válidos.")).sort((a, b) => a - b),
      start: integer(start, 0, 1439, "Ingrese una hora de inicio válida."),
      end: integer(end, 1, 1440, "Ingrese una hora de fin válida."),
    };
  });
  const dates = new Set<string>();
  const exceptions = body.exceptions.map((value: unknown) => {
    const item = object(value);
    const date = item.date;
    if (typeof date !== "string" || !/^[2-9]\d{3}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestException("Ingrese una fecha válida para la excepción.");
    }
    const parsed = new Date(date + "T00:00:00Z");
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || dates.has(date)) {
      throw new BadRequestException("Ingrese una fecha válida que no tenga otra excepción.");
    }
    dates.add(date);
    return { date, reason: reason(item.reason) };
  });
  return {
    revision: integer(body.revision, 0, 2147483647, "Vuelva a cargar la configuración del horario."),
    ruleRevision: integer(body.ruleRevision, 1, 2147483647, "Vuelva a cargar la configuración de la actividad."),
    durationMinutes: integer(body.durationMinutes, 1, 1440, "Ingrese una duración entre 1 y 1440 minutos."),
    blocks, exceptions,
    ...(body.forceMajeureReason !== undefined && { forceMajeureReason: reason(body.forceMajeureReason) }),
    ...(typeof body.confirmation === "string" && { confirmation: body.confirmation }),
  };
}

function validateIds(...ids: string[]) {
  if (!ids.every(isDatabaseIdentifier)) throw new BadRequestException("Seleccione un laboratorio y una actividad válidos.");
}

@ApiTags("Activity schedules")
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller("laboratories/:laboratoryId/activities/:activityId/schedule")
export class ManageScheduleController {
  constructor(private readonly schedules: ManageScheduleService) {}

  @Get()
  read(@Param("laboratoryId") lab: string, @Param("activityId") activity: string, @Req() request: InstitutionalRequest) {
    validateIds(lab, activity);
    return this.schedules.read(request.actor, lab, activity);
  }

  @Patch()
  update(@Param("laboratoryId") lab: string, @Param("activityId") activity: string, @Body() body: unknown, @Req() request: InstitutionalRequest) {
    validateIds(lab, activity);
    return this.schedules.update(request.actor, lab, activity, parseSchedule(body));
  }
}
