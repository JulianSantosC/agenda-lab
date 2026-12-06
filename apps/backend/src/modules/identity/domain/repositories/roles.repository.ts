// Defines the contract for accessing application roles.

import type { Role } from '../entities/role.entity';

export abstract class RolesRepository {
  abstract findById(id: string): Promise<Role | null>;

  // Retrieves a role by its unique name.
  abstract findByName(name: string): Promise<Role | null>;
}
