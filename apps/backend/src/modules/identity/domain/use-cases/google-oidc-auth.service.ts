/* 
Five goals:
1. Request an authorization URL and security values ​​from GoogleOidcClient.
2. Generate a random secret to link the login attempt to the browser.
3. Calculate the hashes for the state and the browser secret.
4. Save the transaction in PostgreSQL.
5. Return the URL to which the user should be redirected.
*/

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';

import { GoogleOidcClient } from '../../infrastructure/google-oidc/google-oidc.client';

import {
  OidcTransactionsRepository,
} from '../repositories/oidc-transactions.repository';

// Each login attempt remains valid for five minutes.
const OIDC_TRANSACTION_TTL_MS = 5 * 60 * 1000;

@Injectable()
export class GoogleOidcAuthService {
  constructor(
    private readonly googleOidcClient: GoogleOidcClient,
    private readonly transactionsRepository: OidcTransactionsRepository,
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

    return claims;
  }


  // SHA-256 produces a fixed-length hexadecimal hash.
  private hashValue(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }
}
