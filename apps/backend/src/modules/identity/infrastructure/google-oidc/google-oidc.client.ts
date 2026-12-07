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
        const hostedDomain = config.hd; // Retrieve the hosted domain from the configuration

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
                hd: hostedDomain, // Include the hosted domain parameter in the authorization request
                redirect_uri: config.redirectUri.href,
                scope: 'openid email profile',
                prompt: 'select_account',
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

    // Complete the authentication flow after Google redirects the user.
    async completeAuthorizationRequest(
    callbackParameters: URLSearchParams, // Receives the parameters that Google sent to the callback.
        transaction: {
            state: string;
            nonce: string;
            codeVerifier: string;
        },
    ) {
        const oidc = await import('openid-client');
        const config = getGoogleOidcConfig();
        const oidcConfiguration = await this.getConfiguration();

        // Build the callback URL using our registered redirect URI.
        const callbackUrl = new URL(config.redirectUri);
        callbackUrl.search = callbackParameters.toString();

        // Exchange the authorization code and validate OIDC security values.
        const tokens = await oidc.authorizationCodeGrant( // Exchange the code for the tokens.
            oidcConfiguration,
            callbackUrl,
            {
                expectedState: transaction.state, // Verify that the response corresponds to the original login session.
                expectedNonce: transaction.nonce, // Check the nonce within the ID Token.
                pkceCodeVerifier: transaction.codeVerifier, // Allows for the completion of the PKCE validation.
            },
        );

        // Obtain claims from the validated ID Token.
        const claims = tokens.claims(); // Retrieves data from the validated ID Token.

        if (!claims) {
            throw new Error('Google did not return a valid ID Token.');
        }

        return claims;
    }
    
}
