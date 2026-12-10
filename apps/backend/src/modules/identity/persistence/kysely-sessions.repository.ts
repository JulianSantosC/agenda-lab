/*
 * Implements session persistence using Kysely and PostgreSQL.
 * Handles session creation, retrieval, expiration validation,
 * activity tracking and revocation.
 */

import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';

import { DatabaseService } from '../../../infrastructure/database/database.service';

import type { Session } from '../domain/entities/session.entity';

import {
  SessionsRepository,
  type CreateSession,
} from '../domain/repositories/sessions.repository';

@Injectable()
export class KyselySessionsRepository implements SessionsRepository {
  constructor(private readonly database: DatabaseService) {}

  // Creates a session storing only the hash of its original token.
  async create(session: CreateSession): Promise<Session> {
    const result = await sql<Session>`
      INSERT INTO public.sessions (
        user_id,
        token_hash,
        expires_at
      )
      VALUES (
        ${session.userId},
        ${session.tokenHash},
        ${session.expiresAt}
      )
      RETURNING *
    `.execute(this.database.db);

    return result.rows[0];
  }

  // Retrieves a session without modifying its activity timestamp.
  async findByTokenHash(
    tokenHash: string,
  ): Promise<Session | null> {
    const result = await sql<Session>`
      SELECT *
      FROM public.sessions
      WHERE token_hash = ${tokenHash}
    `.execute(this.database.db);

    return result.rows[0] ?? null;
  }

  // Atomically validates the session and refreshes its activity (update last_activity_at field).
  /**
   * This method validate 5 conditions:
   * 1. The session exists and matches the provided token hash.
   * 2. The session is not revoked.
   * 3. The session is not expired (Not more than 24 hours have passed).
   * 4. The session has been active in the last 30 minutes.
   * 5. The user associated with the session is active.
   */
  async validateAndRefresh(
    tokenHash: string,
  ): Promise<Session | null> {
    const result = await sql<Session>`
      UPDATE public.sessions
      SET last_activity_at = now()
      WHERE token_hash = ${tokenHash}
        AND revoked_at IS NULL
        AND expires_at > now()
        AND last_activity_at > now() - INTERVAL '30 minutes'
        AND EXISTS (
          SELECT 1
          FROM public.users
          WHERE users.id = sessions.user_id
            AND users.is_active = true
        )
      RETURNING *
    `.execute(this.database.db);

    // No row is returned if the session is invalid.
    return result.rows[0] ?? null;
  }

  // Revokes the session while preserving its historical record.
  async revoke(tokenHash: string): Promise<void> {
    await sql`
      UPDATE public.sessions
      SET revoked_at = now()
      WHERE token_hash = ${tokenHash}
        AND revoked_at IS NULL
    `.execute(this.database.db);
  }
}