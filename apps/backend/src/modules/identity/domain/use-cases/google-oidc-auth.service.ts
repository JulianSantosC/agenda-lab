/* 
Five goals:
1. Request an authorization URL and security values ​​from GoogleOidcClient.
2. Generate a random secret to link the login attempt to the browser.
3. Calculate the hashes for the state and the browser secret.
4. Save the transaction in PostgreSQL.
5. Return the URL to which the user should be redirected.
*/

import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';

import { GoogleOidcClient } from '../../infrastructure/google-oidc/google-oidc.client.js';

import {
  OidcTransactionsRepository,
} from '../repositories/oidc-transactions.repository.js';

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

  // SHA-256 produces a fixed-length hexadecimal hash.
  private hashValue(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }
}
