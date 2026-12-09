// Validates the fields sent by the administrator via HTTP when editing the laboratory.
// Omitted fields retain their current value.
import { IsInt, IsString, Matches, Min, ValidateIf } from 'class-validator';

export class UpdateLaboratoryDto {
  @ValidateIf((_, value) => value !== undefined) // 
  @IsString()
  @Matches(/\S/, { message: 'El nombre debe contener al menos un carácter visible.' })
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/\S/, { message: 'El nombre debe contener al menos un carácter visible.' })
  location?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/\S/, { message: 'El nombre debe contener al menos un carácter visible.' })
  description?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt({ message: 'El aforo máximo debe ser un número entero.' })
  @Min(1, { message: 'El aforo máximo debe ser mayor que cero.' })
  maxCapacity?: number;
}