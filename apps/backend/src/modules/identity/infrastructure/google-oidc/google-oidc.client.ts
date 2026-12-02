/* It connects to Google and generate the necessary data to start the authentication
Goals
Discover Google’s endpoints and metadata.
Configure our OAuth client.
Generate authorization requests.
Prepare the cryptographic parameters for the flow. */
import { Injectable } from '@nestjs/common';
// import * as oidc from 'openid-client';
import type * as Oidc from 'openid-client' with { 'resolution-mode': 'import' };

import { getGoogleOidcConfig } from './google-oidc.config';

// general structure
export interface GoogleAuthorizationRequest {
    authorizationUrl: string;
    state: string;
    nonce: string;
    codeVerifier: string;
}

@Injectable()
export class GoogleOidcClient {
    private configuration?: Promise<Oidc.Configuration>;

    private getConfiguration(): Promise<Oidc.Configuration> {
        if (!this.configuration) {
            this.configuration = (async () => {
                const oidc = await import('openid-client');
                const config = getGoogleOidcConfig();

                return oidc.discovery(
                    config.issuer,
                    config.clientId,
                    {
                        client_secret: config.clientSecret,
                    },
                );
            })().catch((error: unknown) => {
                this.configuration = undefined;
                throw error;
            });
        }

        return this.configuration;
    }

    // Generate the authorization URL and the OIDC security values.
    async createAuthorizationRequest(): Promise<GoogleAuthorizationRequest> {
        const oidc = await import('openid-client');
        const config = getGoogleOidcConfig();
        const oidcConfiguration = await this.getConfiguration();

        // Generate unique values for this authorization transaction.
        const state = oidc.randomState();
        const nonce = oidc.randomNonce();
        const codeVerifier = oidc.randomPKCECodeVerifier();

        // Generate the S256 PKCE challenge.
        const codeChallenge =
            await oidc.calculatePKCECodeChallenge(codeVerifier);

        // Build the Google authorization URL.
        const authorizationUrl = oidc.buildAuthorizationUrl(
            oidcConfiguration,
            {
                redirect_uri: config.redirectUri.href,
                scope: 'openid email profile',
                response_type: 'code',
                code_challenge: codeChallenge,
                code_challenge_method: 'S256',
                state,
                nonce,
            },
        );

        return {
            authorizationUrl: authorizationUrl.href,
            state,
            nonce,
            codeVerifier,
        };
    }
}
