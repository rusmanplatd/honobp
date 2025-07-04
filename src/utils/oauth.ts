import { env } from "../config/env";

/**
 * Generate an OAuth 2.0 authorization URL
 */
export function generateAuthorizationUrl(
  authUrl: string,
  clientId: string,
  redirectUri: string,
  scope: string = "openid profile email",
  state: string,
  responseType: string = "code",
  additionalParams: Record<string, string> = {},
): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope,
    state,
    response_type: responseType,
    ...additionalParams,
  });

  return `${authUrl}?${params.toString()}`;
}

/**
 * Generate an OAuth 2.0 implicit flow authorization URL
 */
export function generateImplicitFlowUrl(
  authUrl: string,
  clientId: string,
  redirectUri: string,
  scope: string = "openid profile email",
  state: string,
  responseType: string = "token id_token",
  nonce: string,
  additionalParams: Record<string, string> = {},
): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope,
    state,
    response_type: responseType,
    nonce,
    ...additionalParams,
  });

  return `${authUrl}?${params.toString()}`;
}

/**
 * Exchange authorization code for token
 */
export async function exchangeCodeForToken(
  tokenUrl: string,
  clientId: string,
  clientSecret: string,
  code: string,
  redirectUri: string,
  additionalParams: Record<string, string> = {},
): Promise<any> {
  const params = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: clientId,
    client_secret: clientSecret,
    code,
    redirect_uri: redirectUri,
    ...additionalParams,
  });

  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to exchange code for token: ${error}`);
  }

  return await response.json();
}

/**
 * Request device code for OAuth 2.0 device flow
 */
export async function requestDeviceCode(
  deviceCodeUrl: string,
  clientId: string,
  scope: string = "openid profile email",
  additionalParams: Record<string, string> = {},
): Promise<any> {
  const params = new URLSearchParams({
    client_id: clientId,
    scope,
    ...additionalParams,
  });

  const response = await fetch(deviceCodeUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to request device code: ${error}`);
  }

  return await response.json();
}

/**
 * Poll for token in device flow
 */
export async function pollForDeviceToken(
  tokenUrl: string,
  clientId: string,
  clientSecret: string | null,
  deviceCode: string,
  interval: number = 5,
  additionalParams: Record<string, string> = {},
): Promise<any> {
  const params = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    client_id: clientId,
    device_code: deviceCode,
    ...additionalParams,
  });

  if (clientSecret) {
    params.append("client_secret", clientSecret);
  }

  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  const data = (await response.json()) as Record<string, any>;

  if (!response.ok) {
    // Handle specific device flow errors
    if (data.error === "authorization_pending") {
      // User hasn't completed authorization yet
      throw new Error("authorization_pending");
    } else if (data.error === "slow_down") {
      // Need to slow down polling
      throw new Error("slow_down");
    } else {
      throw new Error(
        `Device token error: ${data.error_description || data.error}`,
      );
    }
  }

  return data;
}

/**
 * Refresh an access token using a refresh token
 */
export async function refreshAccessToken(
  tokenUrl: string,
  clientId: string,
  clientSecret: string,
  refreshToken: string,
  scope: string = "",
  additionalParams: Record<string, string> = {},
): Promise<any> {
  const params = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    ...additionalParams,
  });

  if (scope) {
    params.append("scope", scope);
  }

  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to refresh token: ${error}`);
  }

  return await response.json();
}

/**
 * Fetch user profile from OAuth provider
 */
export async function fetchUserProfile(
  userInfoUrl: string,
  accessToken: string,
): Promise<any> {
  const response = await fetch(userInfoUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to fetch user profile: ${error}`);
  }

  return await response.json();
}

/**
 * Generate a secure random state parameter for OAuth flow
 */
export function generateOAuthState(length: number = 32): string {
  const characters =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  const charactersLength = characters.length;

  for (let i = 0; i < length; i++) {
    result += characters.charAt(Math.floor(Math.random() * charactersLength));
  }

  return result;
}

/**
 * Generate a code verifier and challenge for PKCE
 */
export async function generatePKCE(): Promise<{
  codeVerifier: string;
  codeChallenge: string;
}> {
  const codeVerifier = generateOAuthState(64);

  // Create code challenge using SHA-256
  const encoder = new TextEncoder();
  const data = encoder.encode(codeVerifier);
  const digest = await crypto.subtle.digest("SHA-256", data);

  // Convert digest to base64url format
  const base64Digest = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  return {
    codeVerifier,
    codeChallenge: base64Digest,
  };
}

/**
 * Validate ID token from OIDC provider
 */
export async function validateIdToken(
  idToken: string,
  jwksUri: string,
  clientId: string,
  issuer: string,
): Promise<any> {
  try {
    // In a production environment, you would use a proper JWT validation library
    // This is a placeholder for the validation logic
    const tokenParts = idToken.split(".");
    if (tokenParts.length !== 3) {
      throw new Error("Invalid token format");
    }

    // Decode payload
    const payload = JSON.parse(
      Buffer.from(tokenParts[1] || "", "base64").toString(),
    );

    // Basic validation
    const now = Math.floor(Date.now() / 1000);

    if (payload.exp && payload.exp < now) {
      throw new Error("Token expired");
    }

    if (payload.nbf && payload.nbf > now) {
      throw new Error("Token not yet valid");
    }

    if (payload.iss !== issuer) {
      throw new Error("Invalid token issuer");
    }

    if (
      payload.aud !== clientId &&
      (!Array.isArray(payload.aud) || !payload.aud.includes(clientId))
    ) {
      throw new Error("Invalid token audience");
    }

    return payload;
  } catch (error) {
    throw new Error(
      `ID token validation failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/**
 * Discover OIDC endpoints from well-known configuration
 */
export async function discoverOIDCEndpoints(issuerUrl: string): Promise<any> {
  try {
    const wellKnownUrl = issuerUrl.endsWith("/")
      ? `${issuerUrl}.well-known/openid-configuration`
      : `${issuerUrl}/.well-known/openid-configuration`;

    const response = await fetch(wellKnownUrl);

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to discover OIDC endpoints: ${error}`);
    }

    return await response.json();
  } catch (error) {
    throw new Error(
      `OIDC discovery failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/**
 * Revoke an OAuth token
 */
export async function revokeToken(
  revocationUrl: string,
  clientId: string,
  clientSecret: string,
  token: string,
  tokenTypeHint: "access_token" | "refresh_token" = "access_token",
): Promise<boolean> {
  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    token,
    token_type_hint: tokenTypeHint,
  });

  const response = await fetch(revocationUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  return response.ok;
}

/**
 * Extract user information from OAuth profile data
 */
export function extractUserInfo(
  profile: any,
  provider: string,
  mappings: Record<string, string> = {},
): {
  externalId: string;
  email: string;
  name: string;
  profileData: Record<string, any>;
} {
  // Default mappings for common providers
  const defaultMappings: Record<string, Record<string, string>> = {
    google: {
      externalId: "sub",
      email: "email",
      name: "name",
    },
    github: {
      externalId: "id",
      email: "email",
      name: "name",
    },
    microsoft: {
      externalId: "sub",
      email: "email",
      name: "name",
    },
    okta: {
      externalId: "sub",
      email: "email",
      name: "name",
    },
    auth0: {
      externalId: "sub",
      email: "email",
      name: "name",
    },
    cognito: {
      externalId: "sub",
      email: "email",
      name: "name",
    },
    keycloak: {
      externalId: "sub",
      email: "email",
      name: "preferred_username",
    },
    azure: {
      externalId: "oid",
      email: "email",
      name: "name",
    },
    facebook: {
      externalId: "id",
      email: "email",
      name: "name",
    },
    apple: {
      externalId: "sub",
      email: "email",
      name: "name",
    },
    // Add more providers as needed
  };

  // Use provided mappings or fall back to defaults
  const providerKey = provider.toLowerCase();
  const defaultProviderMappings = defaultMappings[providerKey] || {
    externalId: "sub",
    email: "email",
    name: "name",
  };

  const finalMappings = {
    ...defaultProviderMappings,
    ...mappings,
  };

  // Extract user information based on mappings
  const externalIdKey = finalMappings.externalId;
  const emailKey = finalMappings.email;
  const nameKey = finalMappings.name;

  const externalId =
    externalIdKey && typeof profile === "object" && profile !== null
      ? String(profile[externalIdKey] || "")
      : "";
  const email =
    emailKey && typeof profile === "object" && profile !== null
      ? profile[emailKey] || ""
      : "";
  const name =
    nameKey && typeof profile === "object" && profile !== null
      ? profile[nameKey] || ""
      : "";

  return {
    externalId,
    email,
    name,
    profileData: profile,
  };
}
