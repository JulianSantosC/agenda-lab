import { Controller, Get, Logger, Req, Res, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  GoogleAccountRejected,
  GoogleOidcAuthService,
} from '../../../domain/services/google-oidc-auth.service';
import { SessionService } from '../../../domain/services/session.service';
import { getGoogleOidcConfig } from '../../../infrastructure/google-oidc/google-oidc.config';
import { Public } from '../decorators/public.decorator';

const callbackPath = '/auth/google/callback';

@Controller('auth')
export class GoogleAuthController {
  private readonly logger = new Logger(GoogleAuthController.name);
  private readonly cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
  };

  constructor(
    private readonly googleOidcAuthService: GoogleOidcAuthService,
    private readonly sessionService: SessionService,
  ) {}

  @Public()
  @Get('google')
  async startGoogleLogin(@Req() request: Request, @Res() response: Response) {
    response.set('Cache-Control', 'no-store');
    try {
      const { redirectUri } = getGoogleOidcConfig();
      // The web proxy forwards the browser host; the callback uses the configured host.
      const forwardedHost = request.get('x-forwarded-host');
      const browserHost = forwardedHost?.split(',')[0]?.trim() || request.hostname;
      const browserHostname = browserHost.replace(/:\d+$/, '').toLowerCase();
      if (browserHostname !== redirectUri.hostname) {
        return response.redirect(new URL('/auth/google', redirectUri).href);
      }

      const token = request.cookies?.agenda_lab_session;
      if (typeof token === 'string' && token) {
        try {
          await this.sessionService.validateSession(token);
          return this.redirectToWeb(response, '/catalog');
        } catch (error) {
          if (!(error instanceof UnauthorizedException)) throw error;
          response.clearCookie('agenda_lab_session', { ...this.cookieOptions, path: '/' });
        }
      }

      const login = await this.googleOidcAuthService.startLogin();
      response.cookie(`oidc_binding_${login.state}`, login.browserBinding, {
        ...this.cookieOptions,
        path: callbackPath,
        maxAge: login.cookieMaxAge,
      });
      return response.redirect(login.authorizationUrl);
    } catch (error) {
      return this.redirectFailure(response, error);
    }
  }

  @Public()
  @Get('google/callback')
  async completeGoogleLogin(@Req() request: Request, @Res() response: Response) {
    response.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    try {
      const parameters = new URL(request.originalUrl, 'http://localhost').searchParams;
      const state = parameters.get('state');
      if (!state) throw new UnauthorizedException('Missing OIDC state.');

      const cookieName = `oidc_binding_${state}`;
      const browserBinding = request.cookies?.[cookieName];
      if (!browserBinding) throw new UnauthorizedException('Missing OIDC browser binding.');
      response.clearCookie(cookieName, { ...this.cookieOptions, path: callbackPath });

      const { session, isNewUser } = await this.googleOidcAuthService.completeLogin(
        parameters,
        browserBinding,
      );
      response.cookie('agenda_lab_session', session.token, {
        ...this.cookieOptions,
        path: '/',
        expires: session.expiresAt,
      });
      return this.redirectToWeb(response, isNewUser ? '/sign-in/complete' : '/catalog');
    } catch (error) {
      return this.redirectFailure(response, error);
    }
  }

  private redirectFailure(response: Response, error: unknown) {
    const reason = error instanceof GoogleAccountRejected ? error.reason : 'google-error';
    this.logger.warn(`Google sign-in failed: ${reason} (${error instanceof Error ? error.name : 'UnknownError'})`);
    return this.redirectToWeb(response, `/?error=${reason}`);
  }

  private redirectToWeb(response: Response, path: string) {
    const webOrigin = process.env.AUTH_WEB_ORIGIN;
    return response.redirect(webOrigin ? new URL(path, webOrigin).href : path);
  }
}
