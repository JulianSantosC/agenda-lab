// Defines the contract for accessing application roles.

import type { Role } from '../entities/role.entity';

export abstract class RolesRepository {
  // Retrieves a role by its unique name.
  abstract findByName(name: string): Promise<Role | null>;
}