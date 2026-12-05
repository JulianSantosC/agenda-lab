/*
 * Defines the contracts for session persistence.
 * Supports session creation, retrieval, activity tracking
 * and revocation without depending on a database implementation.
 */

import type { Session } from '../entities/session.entity';

// Contains the required data to create a new session.
export type CreateSession = {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
};

export abstract class SessionsRepository {
  // Create a new user after login
  abstract create(session: CreateSession): Promise<Session>;

  // Finds a session using the hash of the received token.
  abstract findByTokenHash(
    tokenHash: string,
  ): Promise<Session | null>;

  // Atomically validates the session and refreshes its activity.
  // Returns null if the session is expired, revoked or inactive.
  abstract validateAndRefresh(
    tokenHash: string,
  ): Promise<Session | null>;

  // Invalidates a session when the user logs out, without deleting its record.
  abstract revoke(tokenHash: string): Promise<void>;
}