/* 
Five goals:
1. Request an authorization URL and security values ​​from GoogleOidcClient.
2. Generate a random secret to link the login attempt to the browser.
3. Calculate the hashes for the state and the browser secret.
4. Save the transaction in PostgreSQL.
5. Return the URL to which the user should be redirected.
*/

/*
 * Manages the Google OIDC authentication flow.
 * Creates and validates secure login transactions,
 * verifies Google's authentication response and
 * resolves the authenticated identity into a local user.
 */

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';

import { GoogleOidcClient } from '../../infrastructure/google-oidc/google-oidc.client';

import {
  OidcTransactionsRepository,
} from '../repositories/oidc-transactions.repository';

import { UserIdentityService } from './user-identity.service';

import { SessionService } from './session.service';

// Each login attempt remains valid for five minutes.
const OIDC_TRANSACTION_TTL_MS = 5 * 60 * 1000;

@Injectable()
export class GoogleOidcAuthService {
  /* the constructor injects the dependencies needed for the service to
  function, including the Google OIDC client, the transaction repository,
  the user identity service, and the session service.*/
  constructor(
    private readonly googleOidcClient: GoogleOidcClient,
    private readonly transactionsRepository: OidcTransactionsRepository,
    private readonly userIdentityService: UserIdentityService,
    private readonly sessionService: SessionService,
  ) {}

  async startLogin() {
    // Generate the authorization URL and the OIDC security values.
    const oidcRequest = await this.googleOidcClient.createAuthorizationRequest();

    // Generate a separate random secret to bind this transaction
    // to the browser that initiated the login.
    const browserBinding = randomBytes(32).toString('base64url');

    // Store hashes instead of the original state and browser binding.
    // Allow validate that the answer obtained from google matches the Auth process that we start
    const stateHash = this.hashValue(oidcRequest.state);
    // It makes it possible to verify that the person receiving the response is using the same browser that initiated the process.
    const browserBindingHash = this.hashValue(browserBinding);

    // Persist the transaction before redirecting the user to Google.
    await this.transactionsRepository.create({
      stateHash,
      nonce: oidcRequest.nonce,
      codeVerifier: oidcRequest.codeVerifier,
      browserBindingHash,
      expiresAt: new Date(Date.now() + OIDC_TRANSACTION_TTL_MS),
    });

    return {
      authorizationUrl: oidcRequest.authorizationUrl,
      state: oidcRequest.state,
      // This value shouldn't be sent to the frontend, it will be saved as an HttpOnly to avoid JavaScript access.
      browserBinding,
      cookieMaxAge: OIDC_TRANSACTION_TTL_MS,
    };
  }


  // Complete the login process after Google's callback.
  async completeLogin(
    callbackParameters: URLSearchParams,
    browserBinding: string,
  ) {
    // Retrieve the state returned by Google.
    const state = callbackParameters.get('state');

    if (!state) {
      throw new UnauthorizedException('Missing OIDC state.');
    }

    // Hash the values to look up the original transaction.
    const stateHash = this.hashValue(state); // Reproduce the hash of the state that we saved in the database to find the transaction.
    const browserBindingHash = this.hashValue(browserBinding);

    // Consume the transaction (validate the data and invalidate it, so it cannot be reused)
    const transaction = await this.transactionsRepository.consume(
      stateHash,
      browserBindingHash,
    );

    if (!transaction) {
      throw new UnauthorizedException(
        'Invalid, expired or already consumed OIDC transaction.',
      );
    }

    // Handle case when the user cancel the login process in the Google page and return to our callback endpoint with an error
    if (callbackParameters.has('error')) {
      throw new UnauthorizedException(
        'Google authorization was cancelled or denied.',
      );
    }

    // Exchange the authorization code and validate the OIDC response.
    const claims = await this.googleOidcClient.completeAuthorizationRequest(
      callbackParameters,
      {
        state, // Which try is this? The one that we saved in the database, and that we are now validating.
        nonce: transaction.nonce,
        codeVerifier: transaction.code_verifier,
      },
    );

    // Resolve the verified Google identity into a local AgendaLab user.
    // Existing users retain their assigned role, while new users
    // receive the default student role.
    // const user = await this.userIdentityService.resolveUser(claims);
    
    // Validate the required identity claims before resolving the local user.
    if (
      typeof claims.email !== 'string' ||
      typeof claims.name !== 'string' ||
      claims.email_verified !== true
    ) {
      throw new UnauthorizedException(
        'Missing or invalid Google identity claims.',
      );
    }

    // Ensure the Google identity belongs to the institutional domain (extra validation).
    if (claims.hd !== 'unal.edu.co') {
      throw new UnauthorizedException(
        'Debes iniciar sesión con una cuenta institucional de la UNAL.',
      );
    }

    // Map Google's OIDC claims to our internal identity model.
    const user = await this.userIdentityService.resolveUser({
      sub: claims.sub,
      email: claims.email,
      emailVerified: claims.email_verified,
      fullName: claims.name,
      photoUrl: typeof claims.picture === 'string'
        ? claims.picture
        : null,
    });

    // Create an application session after validating the local user.
    const session = await this.sessionService.createSession(user.id);

    // Return the authenticated user and the newly created session.
    return {
      user,
      session,
    };

  }


  // SHA-256 produces a fixed-length hexadecimal hash.
  private hashValue(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }
}
