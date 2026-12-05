// Code that executes use-cases contracts
import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';

import { DatabaseService } from '../../../infrastructure/database/database.service';

import type { User } from '../domain/entities/user.entity';

import {
  UsersRepository,
  type CreateUser,
} from '../domain/repositories/users.repository';

@Injectable()
export class KyselyUsersRepository implements UsersRepository {
  constructor(private readonly database: DatabaseService) {}

  // Search for a user by their unique Google identifier.
  async findByGoogleSub(googleSub: string): Promise<User | null> {
    const result = await sql<User>`
      SELECT *
      FROM public.users
      WHERE google_sub = ${googleSub}
    `.execute(this.database.db);

    return result.rows[0] ?? null; // Return the first user found or null if none exist
  }

  // Search for a user by their institutional email.
  async findByEmail(email: string): Promise<User | null> {
    const result = await sql<User>`
      SELECT *
      FROM public.users
      WHERE email = ${email}
    `.execute(this.database.db);

    return result.rows[0] ?? null; // Return the first user found or null if none exist
  }

  // Registers a new user without raising an error
  // when a concurrent request has already registered them.
  async create(user: CreateUser): Promise<User | null> {
    const result = await sql<User>`
      INSERT INTO public.users (
        public_id,
        full_name,
        email,
        google_sub,
        photo_url,
        role_id
      )
      VALUES (
        ${user.publicId},
        ${user.fullName},
        ${user.email},
        ${user.googleSub},
        ${user.photoUrl},
        ${user.roleId}
      )
      ON CONFLICT DO NOTHING
      RETURNING *
    `.execute(this.database.db);

    // No row is returned if the insertion was skipped.
    return result.rows[0] ?? null;
  }

  // Update the last login timestamp for a user.
  async updateLastLogin(userId: string): Promise<void> {
    await sql`
      UPDATE public.users
      SET last_login = now()
      WHERE id = ${userId}
    `.execute(this.database.db);
  }

  // Retrieves the user associated with an authenticated session.
  async findById(userId: string): Promise<User | null> {
    const result = await sql<User>`
      SELECT *
      FROM public.users
      WHERE id = ${userId}
        AND is_active = true
    `.execute(this.database.db);

    return result.rows[0] ?? null;
}
}