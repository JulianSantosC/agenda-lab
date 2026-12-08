/*
 * Exposes authenticated session operations over HTTP.
 * The global authentication guard validates the session
 * before protected endpoints reach this controller.
 */

import { Post, Res } from '@nestjs/common';
import type { Response } from 'express';

import {
  Controller,
  Get,
  Req,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../guards/session-auth.guard';

import { INSTRUCTOR_ROLE_NAME, isLaboratoryAdmin, STUDENT_ROLE_NAME, UserIdentityService } from '../../../domain/services/user-identity.service';

import { SessionService } from '../../../domain/services/session.service';
import { RolesRepository } from '../../../domain/repositories/roles.repository';

@Controller('auth')
export class SessionController {
  constructor(
    private readonly userIdentityService: UserIdentityService,
    private readonly sessionService: SessionService,
    private readonly roles: RolesRepository,
  ) {}

  // Returns the profile associated with the current session.
  @Get('me')
  async getCurrentUser(@Req() request: AuthenticatedRequest) {
    const user = await this.userIdentityService.getUserById(
      request.auth.userId,
    );
    const role = (await this.roles.findById(user.role_id))?.name ?? "";

    // Never expose internal identifiers or Google identity secrets.
    return {
      publicId: user.public_id,
      fullName: user.full_name,
      email: user.email,
      photoUrl: user.photo_url,
      role: role === STUDENT_ROLE_NAME ? "student" : role === INSTRUCTOR_ROLE_NAME ? "instructor"
        : isLaboratoryAdmin(role) ? "laboratory_admin" : null,
    };
  }

  // Revokes the current session and clears its browser cookie.
  @Post('logout')
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res() response: Response,
  ) {
    const token = request.cookies.agenda_lab_session;

    // Revoke the session in PostgreSQL.
    await this.sessionService.revokeSession(token);

    // Remove the session cookie from the browser.
    response.clearCookie('agenda_lab_session', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });

    return response.status(200).json({
      message: 'Sesión cerrada correctamente.',
    });
  }
}
