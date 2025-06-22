# OAuth 2.0 and OpenID Connect (OIDC) Integration

This document describes how to use the OAuth 2.0 and OpenID Connect (OIDC) features in honobp for authentication and authorization.

## Overview

honobp provides comprehensive support for OAuth 2.0 and OpenID Connect (OIDC) protocols, enabling:

1. Authentication with external identity providers (IdPs)
2. Acting as an OAuth 2.0 / OIDC provider for your applications
3. Supporting various OAuth 2.0 flows:
   - Authorization Code Flow (with PKCE)
   - Implicit Flow
   - Device Flow
   - Refresh Token Flow

## Supported Identity Providers

honobp supports integration with many popular identity providers, including:

- Google
- GitHub
- Microsoft / Azure AD
- Okta
- Auth0
- AWS Cognito
- Keycloak
- Facebook
- Apple
- Any standard OAuth 2.0 or OIDC-compliant provider

## Configuration

### Setting Up an OAuth Provider

To set up an OAuth provider in honobp:

1. Navigate to the SSO settings in your tenant administration panel
2. Click "Add Provider"
3. Fill in the required details:
   - Provider name (for display purposes)
   - Provider type (google, github, etc.)
   - Client ID and Client Secret (obtained from the provider)
   - Additional configuration options

For OIDC providers, you can enable auto-discovery by providing the issuer URL.

### Provider Configuration Options

The `configJson` field allows for additional provider-specific configuration:

```json
{
  "scope": "openid profile email",
  "redirectUri": "https://your-app.com/callback",
  "attributeMappings": {
    "externalId": "sub",
    "email": "email",
    "name": "name"
  },
  "additionalParams": {
    "access_type": "offline",
    "prompt": "consent"
  }
}
```

## OAuth 2.0 Flows

### Authorization Code Flow

The Authorization Code Flow is the most common and secure OAuth 2.0 flow, recommended for server-side applications.

#### Flow Steps:

1. Redirect the user to the authorization URL
2. User authenticates with the provider and grants permissions
3. Provider redirects back to your application with an authorization code
4. Your application exchanges the code for access and refresh tokens
5. Use the access token to access protected resources

#### Example Usage:

```javascript
// Initialize OAuth flow
const response = await fetch('/api/sso/oauth/init', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Tenant-ID': '1'
  },
  body: JSON.stringify({
    providerId: 1,
    redirectUrl: 'https://your-app.com/callback'
  })
});

const { authUrl } = await response.json();

// Redirect user to authorization URL
window.location.href = authUrl;

// On callback page
const urlParams = new URLSearchParams(window.location.search);
const code = urlParams.get('code');
const state = urlParams.get('state');

// Exchange code for tokens
const tokenResponse = await fetch('/api/sso/oauth/callback', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Tenant-ID': '1'
  },
  body: JSON.stringify({ code, state })
});

const { token, user } = await tokenResponse.json();
```

### Implicit Flow

The Implicit Flow is designed for client-side applications (like SPAs) where the client secret cannot be securely stored. It returns tokens directly in the URL fragment.

#### Flow Steps:

1. Redirect the user to the authorization URL with `response_type=token` or `response_type=id_token token`
2. User authenticates with the provider and grants permissions
3. Provider redirects back to your application with tokens in the URL fragment
4. Your application extracts and uses the tokens

#### Example Usage:

```javascript
// Initialize OAuth implicit flow
const response = await fetch('/api/sso/oauth/implicit', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Tenant-ID': '1'
  },
  body: JSON.stringify({
    providerId: 1,
    redirectUrl: 'https://your-app.com/callback'
  })
});

const { authUrl } = await response.json();

// Redirect user to authorization URL
window.location.href = authUrl;

// On callback page - extract tokens from URL fragment
const fragmentParams = new URLSearchParams(window.location.hash.substring(1));
const accessToken = fragmentParams.get('access_token');
const idToken = fragmentParams.get('id_token');
const state = fragmentParams.get('state');

// Validate tokens with backend
const validateResponse = await fetch('/api/sso/oauth/implicit/callback', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    access_token: accessToken,
    id_token: idToken,
    state
  })
});

const { token, user } = await validateResponse.json();
```

### Device Flow

The Device Flow is designed for devices with limited input capabilities or without a browser, such as IoT devices, CLI applications, or smart TVs.

#### Flow Steps:

1. Device requests a device code and user code
2. Device displays the user code and verification URL to the user
3. User visits the verification URL on another device and enters the code
4. Device polls for authorization status
5. Once authorized, device receives access and refresh tokens

#### Example Usage:

```javascript
// Initialize device flow
const initResponse = await fetch('/api/sso/device/init', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Tenant-ID': '1'
  },
  body: JSON.stringify({
    providerId: 1,
    scope: 'openid profile email'
  })
});

const {
  userCode,
  verificationUri,
  verificationUriComplete,
  expiresIn,
  interval
} = await initResponse.json();

// Display instructions to the user
console.log(`Please visit: ${verificationUri}`);
console.log(`And enter code: ${userCode}`);

// Poll for authorization status
let isAuthorized = false;
while (!isAuthorized) {
  // Wait for the polling interval
  await new Promise(resolve => setTimeout(resolve, interval * 1000));
  
  const checkResponse = await fetch('/api/sso/device/check', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Tenant-ID': '1'
    },
    body: JSON.stringify({ userCode })
  });
  
  const result = await checkResponse.json();
  
  if (result.status === 'authorized') {
    isAuthorized = true;
    const { token, user } = result;
    // Use token and user info
  }
}
```

### Refresh Token Flow

Use refresh tokens to obtain new access tokens without requiring user interaction.

```javascript
const response = await fetch('/api/sso/token/refresh', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    providerId: 1,
    refreshToken: 'your-refresh-token'
  })
});

const { access_token, expires_in } = await response.json();
```

## Token Revocation

To revoke an access or refresh token:

```javascript
const response = await fetch('/api/sso/token/revoke', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    providerId: 1,
    token: 'token-to-revoke',
    tokenType: 'access_token' // or 'refresh_token'
  })
});

const { revoked } = await response.json();
```

## Managing OAuth Flows

Each provider can be configured to support specific OAuth flows:

```javascript
// Get supported flows
const getResponse = await fetch('/api/sso/1/flows', {
  headers: {
    'X-Tenant-ID': '1'
  }
});

const { flows } = await getResponse.json();

// Update supported flows
const updateResponse = await fetch('/api/sso/1/flows', {
  method: 'PUT',
  headers: {
    'Content-Type': 'application/json',
    'X-Tenant-ID': '1'
  },
  body: JSON.stringify({
    flows: ['authorization_code', 'implicit', 'device_code', 'refresh_token']
  })
});
```

## Security Considerations

When implementing OAuth 2.0 and OIDC, consider the following security best practices:

1. **Always validate state parameters** to prevent CSRF attacks
2. **Use PKCE** with the Authorization Code Flow
3. **Validate ID tokens** properly, checking the signature, expiration, issuer, and audience
4. **Keep client secrets secure** and never expose them in client-side code
5. **Use the most secure flow** appropriate for your application type
6. **Implement proper token storage** using secure cookies or other secure storage mechanisms
7. **Set appropriate token lifetimes** and implement token rotation
8. **Validate all user input** and parameters

## Troubleshooting

Common issues and solutions:

1. **Invalid redirect URI**: Ensure the redirect URI matches exactly what's registered with the provider
2. **Invalid client credentials**: Double-check client ID and secret
3. **Scope not authorized**: Ensure the requested scopes are enabled for your application
4. **Token validation errors**: Check that the clock on your server is synchronized
5. **CORS issues**: For browser-based applications, ensure proper CORS headers are set

For more detailed logs and debugging, enable debug logging in the application configuration.

## Examples

See the `examples` directory for complete code examples:

- `oauth-client.js`: Example of Authorization Code Flow
- `device-flow-client.js`: Example of Device Flow

## References

- [OAuth 2.0 Specification](https://tools.ietf.org/html/rfc6749)
- [OpenID Connect Core Specification](https://openid.net/specs/openid-connect-core-1_0.html)
- [OAuth 2.0 Device Authorization Grant](https://tools.ietf.org/html/rfc8628)
- [OAuth 2.0 Token Revocation](https://tools.ietf.org/html/rfc7009) 