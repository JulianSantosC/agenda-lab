/* Perform the update requested by the administrator and notify the controller whether it was saved
or if there are any segments that require their attention.*/
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  isLaboratoryAdmin,
  type InstitutionalActor,
} from '../../../identity/domain/services/user-identity.service';
import type { Laboratory } from '../entities/laboratory.entity';
import {
  LaboratoryRepository,
  type LaboratoryChanges,
} from '../repositories/laboratory.repository';

@Injectable()
export class UpdateLaboratorySettingsUseCase {
  constructor(private readonly laboratories: LaboratoryRepository) {}

  async update(
    laboratoryPublicId: string,
    actor: InstitutionalActor,
    changes: LaboratoryChanges,
  ): Promise<Laboratory> {
    if (!isLaboratoryAdmin(actor.role)) {
      throw new ForbiddenException('Su rol no permite configurar el laboratorio.');
    }

    // In a PATCH request, all fields are optional, so the DTO allows {}.
    // Here, we require that the administrator has provided at least one value.
    const hasChanges = Object.values(changes).some(
      (value) => value !== undefined,
    );

    if (!hasChanges) {
      throw new BadRequestException('Envíe al menos un campo para actualizar.');
    }

    const result = await this.laboratories.updateSettings(
      laboratoryPublicId,
      actor.userId,
      changes,
    );

    switch (result.status) {
      case 'not_found':
        throw new NotFoundException('No encontramos un laboratorio a su cargo.');

      case 'capacity_conflict':
        // Nest returns an HTTP 409 with this body. The front end can use
        // the "code" to identify the warning and display the banners.
        throw new ConflictException({
          code: 'LABORATORY_CAPACITY_CONFLICT',
          message: 'El aforo propuesto es menor que la ocupación de algunas franjas futuras.',
          affectedSlots: result.affectedSlots,
        });

      case 'saved':
        return result.laboratory;

      default:
        throw new Error('Estado inesperado al actualizar el laboratorio.');
    }
  }
}