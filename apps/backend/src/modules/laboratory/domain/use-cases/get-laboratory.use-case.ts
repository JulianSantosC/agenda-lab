import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  isLaboratoryAdmin,
  type InstitutionalActor,
} from '../../../identity/domain/services/user-identity.service';
import { LaboratoryRepository } from '../repositories/laboratory.repository';

@Injectable()
export class GetLaboratoryUseCase {
  constructor(private readonly laboratories: LaboratoryRepository) {}

  async getSettingsHistory(laboratoryPublicId: string, actor: InstitutionalActor) {
    if (!isLaboratoryAdmin(actor.role)) {
      throw new ForbiddenException('Su rol no permite consultar el historial del laboratorio.');
    }
    const history = await this.laboratories.findSettingsHistory(laboratoryPublicId, actor.userId);
    if (!history) throw new NotFoundException('No encontramos un laboratorio a su cargo.');
    return history;
  }

  async getLaboratory(laboratoryPublicId: string, actor: InstitutionalActor) {
    if (!isLaboratoryAdmin(actor.role)) {
      throw new ForbiddenException('Su rol no permite configurar el laboratorio.');
    }

    const laboratory = await this.laboratories.findByLaboratoryAndAdmin( //  This also validates that the laboratory belongs to the current user.
      laboratoryPublicId,
      actor.userId,
    );

    if (!laboratory) { // If no laboratory is found.
      throw new NotFoundException('No encontramos un laboratorio a su cargo.');
    }

    return laboratory;
  }
}