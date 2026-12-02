
import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';

import { GoogleOidcAuthService } from '../../../domain/use-cases/google-oidc-auth.service';

@Controller('auth')
export class GoogleAuthController {
  constructor(
    private readonly googleOidcAuthService: GoogleOidcAuthService,
  ) {}

  @Get('google')
  async startGoogleLogin(@Res() response: Response) {
    // Start the OIDC login process and persist its security transaction.
    const login = await this.googleOidcAuthService.startLogin();

    // Use a transaction-specific cookie name to support multiple login tabs.
    const cookieName = `oidc_binding_${login.state}`;

    // Bind this login attempt to the browser using an HttpOnly cookie.
    response.cookie(cookieName, login.browserBinding, { // the cookie creates witht the secret that vinculate the try to the browser
      httpOnly: true, // Avoid JavaScript reads it
      secure: process.env.NODE_ENV === 'production', // Just allow HTTPS in production mode
      sameSite: 'lax', // Allow to google to sent back the cookie when redirecting the user to the callback endpoint
      path: '/auth/google/callback', // Limit the sending of the cookie to the callback endpoint
      maxAge: login.cookieMaxAge, // Limit the lifetime of the cookie to the cookieMaxAge variable (5 minutes)
    });

    // Redirect the browser to Google's authorization page. (callback in this case)
    return response.redirect(login.authorizationUrl);
  }
}
