import { GoogleOidcAuthService } from '../../../domain/services/google-oidc-auth.service';

import {
  Controller,
  Get,
  Res,
  Req,
  UnauthorizedException,
} from '@nestjs/common';

import type { Request, Response } from 'express';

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

  
  @Get('google/callback')
  async completeGoogleLogin(
    @Req() request: Request,
    @Res() response: Response,
  ) {
    // Read the parameters returned by Google.
    const callbackParameters = new URL(
      request.originalUrl,
      'http://localhost',
    ).searchParams;

    const state = callbackParameters.get('state');

    if (!state) {
      throw new UnauthorizedException('Missing OIDC state.');
    }

    // Retrieve the browser-binding cookie for this transaction.
    const cookieName = `oidc_binding_${state}`;
    const browserBinding = request.cookies?.[cookieName];

    if (!browserBinding) {
      throw new UnauthorizedException(
        'Missing browser-binding cookie.',
      );
    }

    // Clear the cookie after retrieving its value.
    response.clearCookie(cookieName, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/auth/google/callback',
    });

    // Complete the Google authentication process and resolve
    // the corresponding AgendaLab user.
    const user = await this.googleOidcAuthService.completeLogin(
      callbackParameters,
      browserBinding,
    );

    // Return only the public user information for testing purposes.
    return response.status(200).json({
      message: 'Google authentication completed successfully.',
      user: {
        publicId: user.public_id,
        email: user.email,
        fullName: user.full_name,
        photoUrl: user.photo_url,
      },
    });
  }

}
