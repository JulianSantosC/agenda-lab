/*
 * Exposes authenticated session operations over HTTP.
 * The global authentication guard validates the session
 * before protected endpoints reach this controller.
 */

import {
  Controller,
  Get,
  Req,
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../guards/session-auth.guard';

import { UserIdentityService } from '../../../domain/services/user-identity.service';

@Controller('auth')
export class SessionController {
  constructor(
    private readonly userIdentityService: UserIdentityService,
  ) {}

  // Returns the profile associated with the current session.
  @Get('me')
  async getCurrentUser(@Req() request: AuthenticatedRequest) {
    const user = await this.userIdentityService.getUserById(
      request.auth.userId,
    );

    // Never expose internal identifiers or Google identity secrets.
    return {
      publicId: user.public_id,
      fullName: user.full_name,
      email: user.email,
      photoUrl: user.photo_url,
    };
  }
}