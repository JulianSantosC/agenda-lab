// Defines the laboratory operations needed by the domain and their possible results.
import type { Laboratory } from '../entities/laboratory.entity';

// Pick limita los campos editables. Partial permite enviar solo los que cambiaron.
export type LaboratoryChanges = Partial<
  Pick<Laboratory, 'name' | 'location' | 'description' | 'maxCapacity'>
>;

export interface CapacityConflict {
  startsAt: string;
  endsAt: string;
  reservedPeople: number;
}

export type UpdateLaboratoryResult =
  | { status: 'saved'; laboratory: Laboratory }
  | { status: 'not_found' }
  | { status: 'capacity_conflict'; affectedSlots: CapacityConflict[] };

export interface LaboratorySettingsChange {
  version: string;
  changedAt: Date;
  changedBy: string | null;
  changes: Partial<Record<keyof LaboratoryChanges, { previous: string | number | null; current: string | number | null }>>;
}

export abstract class LaboratoryRepository {
  abstract findByLaboratoryAndAdmin(
    laboratoryPublicId: string,
    adminUserId: string,
  ): Promise<Laboratory | null>;


  /*The implementation will check the laboratory in charge, evaluate the capacity, and
  save the changes along with their audit in a single transaction.*/
  abstract findSettingsHistory(
    laboratoryPublicId: string,
    adminUserId: string,
  ): Promise<LaboratorySettingsChange[] | null>;

  abstract updateSettings(
    laboratoryPublicId: string,
    adminUserId: string,
    changes: LaboratoryChanges,
  ): Promise<UpdateLaboratoryResult>;
}