/*
 * Protects HTTP requests against Cross-Site Request Forgery
 * by validating the origin of state-changing requests.
 */

import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';

import type { Request } from 'express';

// HTTP methods that must not modify application state.
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class CsrfGuard implements CanActivate {
  private readonly allowedOrigins = new Set(
    (process.env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  );

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    // Skip origin validation for safe HTTP methods.
    if (SAFE_METHODS.has(request.method)) {
      return true;
    }

    // Retrieve the origin of the HTTP request.
    const origin = request.headers.origin;

    // Reject missing or unauthorized origins.
    if (!origin || !this.allowedOrigins.has(origin)) {
      throw new ForbiddenException(
        'El origen de la solicitud no está autorizado.',
      );
    }

    return true;
  }
}