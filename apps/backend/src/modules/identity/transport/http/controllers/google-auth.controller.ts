import { GoogleOidcAuthService } from '../../../domain/services/google-oidc-auth.service';

import {
  Controller,
  Get,
  Res,
  Req,
  UnauthorizedException,
} from '@nestjs/common';

import type { Request, Response } from 'express';

import { SessionService } from '../../../domain/services/session.service';

import { Public } from '../decorators/public.decorator'; // To set endpoint as public, allowing requests without an authenticated application session.

@Controller('auth')
export class GoogleAuthController {
  constructor(
    private readonly googleOidcAuthService: GoogleOidcAuthService,
    private readonly sessionService: SessionService,
  ) {}

  @Public() // This endpoint is public, allowing requests without an authenticated application session.
  @Get('google')
  async startGoogleLogin(@Req() request: Request, @Res() response: Response) {
    // Check whether the browser already has a session token.
    const token = request.cookies?.agenda_lab_session;

    if (typeof token === 'string' && token) {
      try {
        // Validate and refresh the existing session.
        await this.sessionService.validateSession(token);

        // Avoid starting another OIDC authentication flow.
        return response.status(200).json({
          message: 'Ya tienes una sesión activa.',
        });
      } catch (error) {
        // Only continue with login if the session is invalid (unauthorized).
        if (!(error instanceof UnauthorizedException)) {
          throw error;
        }

        // Remove the invalid session cookie.
        response.clearCookie('agenda_lab_session', {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          path: '/',
        });
      }
    }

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

  @Public()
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
      throw new UnauthorizedException('Falta el estado OIDC..');
    }

    // Retrieve the browser-binding cookie for this transaction.
    const cookieName = `oidc_binding_${state}`;
    const browserBinding = request.cookies?.[cookieName];

    if (!browserBinding) {
      throw new UnauthorizedException(
        'Falta la cookie de vinculación del navegador..',
      );
    }

    // Clear the cookie after retrieving its value.
    response.clearCookie(cookieName, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/auth/google/callback',
    });

    // Complete authentication and create an application session.
    const { user, session } =
      await this.googleOidcAuthService.completeLogin(
        callbackParameters,
        browserBinding,
      );

    // Store the original session token in a protected browser cookie.
    response.cookie('agenda_lab_session', session.token, {
      httpOnly: true, // Java Script cannot access the cookie, preventing XSS attacks from stealing the token.
      secure: process.env.NODE_ENV === 'production', // Only send the cookie over HTTPS in production, preventing token exposure in transit.
      sameSite: 'lax', //  // Allow to google to sent back the cookie when redirecting the user to the callback endpoint
      path: '/', // Allows to send the cookie to all endpoints of the application, not just the callback endpoint.
      expires: session.expiresAt, // Set the absolute expiration date of the cookie
    });

    // Return public user information for testing purposes.
    return response.status(200).json({
      message: 'Inicio de sesión completado correctamente.',
      user: {
        publicId: user.public_id,
        email: user.email,
        fullName: user.full_name,
        photoUrl: user.photo_url,
      },
    });
  }

}
