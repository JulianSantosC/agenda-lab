import { BadRequestException } from "@nestjs/common";

export interface WeeklyBlock {
  days: number[];
  start: number;
  end: number;
}

export interface DateException {
  date: string;
  reason: string;
}

export interface ScheduleDefinition {
  blocks: WeeklyBlock[];
  exceptions: DateException[];
}

export const weekdays = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

export function validateWeeklyBlocks(blocks: WeeklyBlock[], duration: number) {
  for (const [index, block] of blocks.entries()) {
    if (block.end <= block.start || block.end - block.start < duration) {
      throw new BadRequestException({
        message: "El rango horario o la duración no son válidos. La hora de fin debe ser posterior a la de inicio y el bloque debe admitir al menos una franja.",
        block: index,
      });
    }
    const overlap = blocks.slice(0, index).findIndex((other) =>
      block.days.some((day) => other.days.includes(day)) && block.start < other.end && block.end > other.start);
    if (overlap >= 0) {
      const day = block.days.find((value) => blocks[overlap].days.includes(value))!;
      throw new BadRequestException({
        message: `Existe un cruce de horarios en los bloques de la actividad el ${weekdays[day - 1]}.`,
        block: index,
        overlap,
      });
    }
  }
}
