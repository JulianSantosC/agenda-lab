import { Type } from "class-transformer";
import { IsInt, IsOptional, Matches, Max, Min, ValidateNested, IsObject } from "class-validator";

class TrainingSlotBody {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Ingrese una fecha válida." })
  date!: string;

  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/, { message: "Ingrese una hora de inicio válida." })
  startTime!: string;

  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/, { message: "Ingrese una hora de fin válida." })
  endTime!: string;
}

export class ActivityTrainingBody {
  @IsInt({ message: "Ingrese un cupo entero." })
  @Min(1, { message: "Ingrese un cupo de al menos una persona." })
  @Max(32767, { message: "Ingrese un cupo válido." })
  maxAttendees!: number;

  @IsOptional()
  @IsObject({ message: "Ingrese los datos de una franja válida." })
  @ValidateNested()
  @Type(() => TrainingSlotBody)
  slot?: TrainingSlotBody;
}
