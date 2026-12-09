import type { Laboratory } from '../entities/laboratory.entity';

export abstract class LaboratoryRepository {
  abstract findByLaboratoryAndAdmin(
    laboratoryPublicId: string,
    adminUserId: string,
  ): Promise<Laboratory | null>;
}