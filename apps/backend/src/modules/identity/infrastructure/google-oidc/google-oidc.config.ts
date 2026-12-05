// Goal of the file: retrieve and validate the environment variables needed to connect to Google.

export interface GoogleOidcConfig {
    issuer: URL;
    clientId: string;
    clientSecret: string;
    redirectUri: URL;
    hd: string; // Hosted domain parameter for Google Workspace users
}

export function getGoogleOidcConfig(): GoogleOidcConfig {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = process.env.GOOGLE_REDIRECT_URI;
    const hd = process.env.GOOGLE_HOSTED_DOMAIN;

    if (!clientId || !clientSecret || !redirectUri || !hd) {
        throw new Error(
            'Missing Google OIDC environment variables.',
        );
    }

    const parsedRedirectUri = new URL(redirectUri);

    const isLocalhost =
        parsedRedirectUri.hostname === 'localhost' ||
        parsedRedirectUri.hostname === '127.0.0.1';

    if (
        parsedRedirectUri.protocol !== 'https:' &&
        !(parsedRedirectUri.protocol === 'http:' && isLocalhost)
    ) {
        throw new Error(
            'Google redirect URI must use HTTPS, except for localhost.',
        );
    }

    return {
        issuer: new URL('https://accounts.google.com'),
        clientId,
        clientSecret,
        redirectUri: parsedRedirectUri,
        hd
    };
}
