/*
 * Protects endpoints by validating the application session.
 * Extracts the session token from the request cookie
 * and attaches the authenticated identity to the request.
 */

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';

import type { Request } from 'express';

import { SessionService } from '../../../domain/services/session.service';

// Extends the HTTP request with authenticated identity information. Useful to avoid passing the userId and sessionId through the request body or query parameters.
export type AuthenticatedRequest = Request & {
  auth: {
    userId: string;
    sessionId: string;
  };
};

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly sessionService: SessionService,
  ) {}

  // Method that determines whether the current request is allowed to proceed based on session validation.
  // Interface that should be implemented by any class that wants to act as a guard in NestJS.
  async canActivate(
    context: ExecutionContext, // Allow to access the request context
  ): Promise<boolean> {
    // Retrieve the current HTTP request.
    const request = context
      .switchToHttp() // Allow access to HTTP communication layer
      .getRequest<AuthenticatedRequest>(); // Get the request from express

    // Extract the original session token from the cookie.
    const token = request.cookies?.agenda_lab_session;

    if (typeof token !== 'string' || !token) {
      throw new UnauthorizedException(
        'Debes iniciar sesión para continuar.',
      );
    }

    // Validate the session and refresh its last activity.
    const session =
      await this.sessionService.validateSession(token);

    // Make the authenticated identity available to controllers.
    request.auth = { // Store (not in DB or web, just in the processament of the request) the authenticated identity in the request object for later use in controllers
      userId: session.user_id,
      sessionId: session.id,
    };

    return true; // Authorize the request to continue (proceed to the next handler (controller in this case))
  }
}