
/*
 * Manages application sessions using the repository pattern.
 * Generates secure session tokens, validates active sessions
 * and handles session revocation.
 */

import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { createHash, randomBytes } from 'node:crypto';

import type { Session } from '../entities/session.entity';

import {
  SessionsRepository,
} from '../repositories/sessions.repository';

// Maximum session lifetime, regardless of user activity (24 hours).
const SESSION_ABSOLUTE_TTL_MS = 24 * 60 * 60 * 1000;

// TODO: set SESSION_INACTIVITY_TTL_MS to 30 minutes (1800000 ms) and replace it in the KyselySessionsRepository.
const SESSION_INACTIVITY_TTL_MS = 1800000;

@Injectable()
export class SessionService {
  constructor(
    private readonly sessionsRepository: SessionsRepository,
  ) {}

  // Creates a new session for an authenticated user.
  async createSession(userId: string) {
    // Generate a cryptographically secure random token (256 bits).
    const token = randomBytes(32).toString('base64url');

    // Store only the hash to prevent token exposure in the database.
    const tokenHash = this.hashToken(token);

    // Calculate the fixed expiration date.
    const expiresAt = new Date(
      Date.now() + SESSION_ABSOLUTE_TTL_MS,
    );

    // Persist the session before returning the original token.
    await this.sessionsRepository.create({
      userId,
      tokenHash,
      expiresAt,
    });

    // The original token will be stored in an HttpOnly cookie.
    return {
      token,
      expiresAt,
    };
  }

  // Validates a session and refreshes its last activity timestamp.
  async validateSession(token: string): Promise<Session> {
    const tokenHash = this.hashToken(token);

    // Validate expiration, inactivity, revocation and account status.
    const session =
      await this.sessionsRepository.validateAndRefresh(tokenHash);

    if (!session) {
      throw new UnauthorizedException(
        'La sesión no es válida o ha expirado.',
      );
    }

    return session;
  }

  // Invalidates the session associated with the received token.
  async revokeSession(token: string): Promise<void> {
    const tokenHash = this.hashToken(token);

    await this.sessionsRepository.revoke(tokenHash);
  }

  // Generates a fixed-length SHA-256 hexadecimal hash.
  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
