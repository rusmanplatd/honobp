# OAuth 2.0 and OpenID Connect (OIDC) Implementation

This document describes the OAuth 2.0 and OpenID Connect (OIDC) implementation in the authentication system.

## Overview

The system supports both standard OAuth 2.0 and OpenID Connect (OIDC) for Single Sign-On (SSO) integration with various identity providers. This allows users to authenticate using their existing accounts from providers like Google, GitHub, Microsoft, Okta, Auth0, and more.

## Supported Features

- **OAuth 2.0 Authorization Code Flow**: Standard OAuth 2.0 authorization code flow for authentication
- **OpenID Connect**: Extended OAuth 2.0 with identity layer
- **PKCE Support**: Enhanced security with Proof Key for Code Exchange
- **Auto-Discovery**: Automatic endpoint discovery for OIDC providers
- **Multiple Identity Providers**: Support for various identity providers
- **JWT Validation**: Validation of ID tokens from OIDC providers
- **User Account Linking**: Link existing accounts with external identity providers
- **Single Sign-On**: Seamless authentication across applications
- **Logout Support**: OIDC RP-initiated logout

## Configuration

### Creating an OAuth/OIDC Provider

To create a new OAuth/OIDC provider, use the SSO management API:

```json
POST /api/sso
{
  "name": "Google SSO",
  "provider": "google",
  "clientId": "your-client-id",
  "clientSecret": "your-client-secret",
  "isOidc": true,
  "issuerUrl": "https://accounts.google.com"
}
```

For OIDC providers, you can specify the `issuerUrl` and the system will automatically discover the necessary endpoints.

For OAuth 2.0 providers, you can specify the endpoints manually in the `configJson` field:

```json
{
  "authorizationEndpoint": "https://example.com/oauth/authorize",
  "tokenEndpoint": "https://example.com/oauth/token",
  "userInfoEndpoint": "https://example.com/oauth/userinfo",
  "scope": "profile email",
  "redirectUri": "https://your-app.com/oauth/callback",
  "attributeMappings": {
    "externalId": "id",
    "email": "email",
    "name": "name"
  }
}
```

### OIDC Discovery

For OIDC providers, you can use the discovery endpoint to automatically configure the provider:

```json
POST /api/sso/oidc/discover
{
  "issuerUrl": "https://accounts.google.com"
}
```

The system will fetch the configuration from the `.well-known/openid-configuration` endpoint and return the discovered endpoints.

## Authentication Flow

### Initiating OAuth Flow

To initiate the OAuth flow, use the following endpoint:

```json
POST /api/sso/oauth/init
{
  "providerId": 1,
  "redirectUrl": "https://your-app.com/oauth/callback"
}
```

This will return an authorization URL that the user should be redirected to:

```json
{
  "success": true,
  "data": {
    "authUrl": "https://accounts.google.com/o/oauth2/auth?client_id=..."
  }
}
```

### Handling OAuth Callback

When the user is redirected back to your application, handle the callback by sending the authorization code and state to:

```json
POST /api/sso/oauth/callback
{
  "code": "authorization-code",
  "state": "state-from-auth-request"
}
```

This will:
1. Validate the state parameter
2. Exchange the authorization code for tokens
3. Fetch the user profile from the provider
4. Create or link a user account
5. Generate a JWT token for authentication

The response will include the user information and authentication token:

```json
{
  "success": true,
  "data": {
    "user": {
      "id": 123,
      "name": "John Doe",
      "email": "john@example.com"
    },
    "token": "jwt-token",
    "redirectUrl": "https://your-app.com/dashboard"
  }
}
```

### OIDC Logout

For OIDC providers that support logout, you can initiate a logout flow:

```json
POST /api/sso/logout/1
```

This will return a logout URL that the user should be redirected to:

```json
{
  "success": true,
  "data": {
    "logoutUrl": "https://accounts.google.com/logout?post_logout_redirect_uri=..."
  }
}
```

## Supported Identity Providers

The system includes built-in support for the following identity providers:

- Google
- GitHub
- Microsoft / Azure AD
- Okta
- Auth0
- AWS Cognito
- Keycloak
- Facebook
- Apple

For other providers, you can configure custom attribute mappings in the provider configuration.

## Security Considerations

- **PKCE**: For public clients, PKCE is automatically used for OIDC providers to prevent authorization code interception attacks
- **State Parameter**: A cryptographically secure random state parameter is used to prevent CSRF attacks
- **Nonce**: For OIDC providers, a nonce is included in the authentication request and validated in the ID token
- **Token Validation**: ID tokens from OIDC providers are validated for signature, expiration, audience, and issuer
- **HTTPS**: All communication with identity providers must be over HTTPS

## Troubleshooting

### Common Issues

1. **Invalid Redirect URI**: Ensure the redirect URI configured in the provider matches the one used in the application
2. **Missing Scopes**: Ensure the provider is configured with the necessary scopes (e.g., `openid profile email`)
3. **Invalid Client Credentials**: Verify the client ID and secret are correct
4. **CORS Issues**: For single-page applications, ensure CORS is properly configured

### Debugging

You can enable debug logging by setting the appropriate log level in the application configuration.

## References

- [OAuth 2.0 Specification](https://oauth.net/2/)
- [OpenID Connect Specification](https://openid.net/connect/)
- [OAuth 2.0 PKCE](https://oauth.net/2/pkce/) 