// Defines the contract for accessing application roles.

export type Role = {
  id: string;
  name: string;
  description: string | null;
};

export abstract class RolesRepository {
  // Retrieves a role by its unique name.
  abstract findByName(name: string): Promise<Role | null>;
}