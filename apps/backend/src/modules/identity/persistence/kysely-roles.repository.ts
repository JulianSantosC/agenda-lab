// Implements role persistence using Kysely and PostgreSQL.

import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';

import { DatabaseService } from '../../../infrastructure/database/database.service';

import type { Role } from '../domain/entities/role.entity';

import {
  RolesRepository,
} from '../domain/repositories/roles.repository';

@Injectable()
export class KyselyRolesRepository implements RolesRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string): Promise<Role | null> {
    const { rows: [role] } = await sql<Role>`
      SELECT id, name, description
      FROM public.roles
      WHERE id = ${id}
    `.execute(this.database.db);

    return role ?? null;
  }

  // Retrieves a role using its unique name instead of a hardcoded ID.
  async findByName(name: string): Promise<Role | null> {
    const result = await sql<Role>`
      SELECT id, name, description
      FROM public.roles
      WHERE name = ${name}
    `.execute(this.database.db);

    // Returns null if the requested role does not exist.
    return result.rows[0] ?? null;
  }
}
