import { db } from "../db";
import {
  ssoProviders,
  users,
  oauthStates,
  oauthDeviceCodes,
} from "../db/schema";
import { eq, and, lt, sql } from "drizzle-orm";
import { generateToken } from "../utils/jwt";
import * as tenantService from "./tenant.service";
import * as userService from "./user.service";
import {
  generateOAuthState,
  generateAuthorizationUrl,
  generateImplicitFlowUrl,
  exchangeCodeForToken,
  fetchUserProfile,
  extractUserInfo,
  discoverOIDCEndpoints,
  generatePKCE,
  validateIdToken,
  requestDeviceCode,
  pollForDeviceToken,
  refreshAccessToken,
  revokeToken,
} from "../utils/oauth";
import { logger } from "../utils/observability";

/**
 * Get all SSO providers for a tenant
 */
export async function getProvidersByTenantId(tenantId: string) {
  return await db
    .select()
    .from(ssoProviders)
    .where(
      and(eq(ssoProviders.tenantId, tenantId), eq(ssoProviders.active, true)),
    );
}

/**
 * Get SSO provider by ID
 */
export async function getProviderById(id: string) {
  const result = await db
    .select()
    .from(ssoProviders)
    .where(eq(ssoProviders.id, id));
  return result[0] || null;
}

/**
 * Get SSO provider by tenant and provider name
 */
export async function getProviderByName(tenantId: string, provider: string) {
  const result = await db
    .select()
    .from(ssoProviders)
    .where(
      and(
        eq(ssoProviders.tenantId, tenantId),
        eq(ssoProviders.provider, provider),
        eq(ssoProviders.active, true),
      ),
    );
  return result[0] || null;
}

/**
 * Create a new SSO provider
 */
export async function createProvider(data: {
  tenantId: string;
  name: string;
  provider: string;
  clientId: string;
  clientSecret: string;
  configJson?: string;
  isOidc?: boolean;
  issuerUrl?: string;
}) {
  // If this is an OIDC provider and an issuer URL is provided, discover endpoints
  if (data.isOidc && data.issuerUrl) {
    try {
      const discoveryData = await discoverOIDCEndpoints(data.issuerUrl);

      // Insert with discovered endpoints
      const result = await db
        .insert(ssoProviders)
        .values({
          ...data,
          configJson: data.configJson || "{}",
          isOidc: true,
          discoveryUrl: `${data.issuerUrl}/.well-known/openid-configuration`,
          authorizationEndpoint: discoveryData.authorization_endpoint,
          tokenEndpoint: discoveryData.token_endpoint,
          userInfoEndpoint: discoveryData.userinfo_endpoint,
          jwksUri: discoveryData.jwks_uri,
          endSessionEndpoint: discoveryData.end_session_endpoint,
        })
        .returning();

      return result[0];
    } catch (error) {
      logger.error("Failed to discover OIDC endpoints:", {
        error,
        issuerUrl: data.issuerUrl,
      });
      // Fall back to manual configuration
    }
  }

  // Standard insert without discovery
  const result = await db
    .insert(ssoProviders)
    .values({
      ...data,
      configJson: data.configJson || "{}",
    })
    .returning();

  return result[0];
}

/**
 * Update an SSO provider
 */
export async function updateProvider(
  id: string,
  data: Partial<{
    name: string;
    clientId: string;
    clientSecret: string;
    configJson: string;
    active: boolean;
    isOidc: boolean;
    issuerUrl: string;
    authorizationEndpoint: string;
    tokenEndpoint: string;
    userInfoEndpoint: string;
    jwksUri: string;
    endSessionEndpoint: string;
  }>,
) {
  // If this is being updated to an OIDC provider and an issuer URL is provided, discover endpoints
  if (data.isOidc && data.issuerUrl) {
    try {
      const discoveryData = await discoverOIDCEndpoints(data.issuerUrl);

      // Update with discovered endpoints
      const result = await db
        .update(ssoProviders)
        .set({
          ...data,
          discoveryUrl: `${data.issuerUrl}/.well-known/openid-configuration`,
          authorizationEndpoint: discoveryData.authorization_endpoint,
          tokenEndpoint: discoveryData.token_endpoint,
          userInfoEndpoint: discoveryData.userinfo_endpoint,
          jwksUri: discoveryData.jwks_uri,
          endSessionEndpoint: discoveryData.end_session_endpoint,
          updatedAt: new Date(),
        })
        .where(eq(ssoProviders.id, id))
        .returning();

      return result[0] || null;
    } catch (error) {
      logger.error("Failed to discover OIDC endpoints:", {
        error,
        issuerUrl: data.issuerUrl,
      });
      // Fall back to manual update
    }
  }

  // Standard update
  const result = await db
    .update(ssoProviders)
    .set({
      ...data,
      updatedAt: new Date(),
    })
    .where(eq(ssoProviders.id, id))
    .returning();

  return result[0] || null;
}

/**
 * Delete an SSO provider
 */
export async function deleteProvider(id: string) {
  const result = await db
    .delete(ssoProviders)
    .where(eq(ssoProviders.id, id))
    .returning();

  return result[0] || null;
}

/**
 * Find user by external ID and provider
 */
export async function findUserByExternalId(
  externalId: string,
  provider: string,
  tenantId: string,
) {
  const result = await db
    .select()
    .from(users)
    .where(
      and(
        eq(users.externalId, externalId),
        eq(users.externalProvider, provider),
      ),
    );

  return result[0] || null;
}

/**
 * Handle SSO authentication
 */
export async function handleSSOAuth(
  tenantId: string,
  provider: string,
  externalId: string,
  email: string,
  name: string,
  profileData: Record<string, any> = {},
) {
  // Check if user already exists
  let user = await findUserByExternalId(externalId, provider, tenantId);

  if (user) {
    // Update existing user
    user = await db
      .update(users)
      .set({
        lastLoginAt: new Date(),
        lastActiveAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning()
      .then((rows) => rows[0]);
  } else {
    // Check if user exists with this email
    const existingUser = await userService.getUserByEmail(email);

    if (existingUser) {
      // Link existing user to SSO provider
      user = await db
        .update(users)
        .set({
          externalId,
          externalProvider: provider,
          lastLoginAt: new Date(),
          lastActiveAt: new Date(),
        })
        .where(eq(users.id, existingUser.id))
        .returning()
        .then((rows) => rows[0]);
    } else {
      // Create new user
      const tenant = await tenantService.getTenantById(tenantId);

      if (!tenant) {
        throw new Error(`Tenant not found: ${tenantId}`);
      }

      const nameParts = name.split(" ");
      const firstName = nameParts[0] || "";
      const lastName =
        nameParts.length > 1 ? nameParts[nameParts.length - 1] : "";

      user = await userService.createUser({
        email,
        firstName,
        lastName,
        tenantId,
        externalId,
        externalProvider: provider,
        emailVerified: true, // Trust SSO provider's email verification
        status: "active",
        profileJson: JSON.stringify({
          ...profileData,
          ssoProvider: provider,
        }),
      });
    }
  }

  if (!user) {
    throw new Error("Failed to create or update user");
  }

  // Generate JWT token
  const token = await generateToken({
    userId: user.id,
    email: user.email,
    tenantId: user.tenantId,
  });

  return {
    user,
    token,
  };
}

/**
 * Get provider configuration
 */
export async function getProviderConfig(providerId: string) {
  const provider = await getProviderById(providerId);
  if (!provider) return null;

  try {
    const config = JSON.parse(provider.configJson || "{}");
    return {
      ...provider,
      config,
    };
  } catch (error) {
    return provider;
  }
}

/**
 * Generate OAuth authorization URL
 */
export async function generateAuthorizationUrl(
  tenantId: string,
  providerId: string,
  redirectUrl: string,
) {
  const provider = await getProviderById(providerId);
  if (!provider || provider.tenantId !== tenantId) {
    throw new Error("Provider not found or does not belong to tenant");
  }

  // Parse provider config
  const configJson = provider.configJson || "{}";
  const config = JSON.parse(configJson);

  // Get authorization endpoint - prefer direct field over config
  const authorizationEndpoint =
    provider.authorizationEndpoint || config.authorizationEndpoint;
  if (!authorizationEndpoint) {
    throw new Error("Authorization endpoint not configured for provider");
  }

  // Generate state parameter for CSRF protection
  const state = generateOAuthState();

  // Generate PKCE code verifier and challenge if OIDC
  let codeVerifier = null;
  let additionalParams: Record<string, string> = config.additionalParams || {};

  // For OIDC, add nonce and PKCE
  if (provider.isOidc) {
    // Generate nonce for OIDC
    const nonce = generateOAuthState();
    additionalParams.nonce = nonce;

    // Generate PKCE for OIDC
    const pkce = await generatePKCE();
    codeVerifier = pkce.codeVerifier;
    additionalParams.code_challenge = pkce.codeChallenge;
    additionalParams.code_challenge_method = "S256";
  }

  // Store state in database
  const expiresAt = new Date();
  expiresAt.setMinutes(expiresAt.getMinutes() + 10); // State expires in 10 minutes

  await db.insert(oauthStates).values({
    state,
    tenantId,
    providerId,
    redirectUrl,
    codeVerifier,
    nonce: additionalParams.nonce,
    expiresAt,
  });

  // Generate authorization URL
  const scope =
    config.scope ||
    (provider.isOidc ? "openid profile email" : "profile email");
  const responseType = config.responseType || "code";

  // Use configured redirect URI or fallback
  const appRedirectUri = config.redirectUri || redirectUrl;

  return generateAuthorizationUrl(
    authorizationEndpoint,
    provider.clientId,
    appRedirectUri,
    scope,
    state,
    responseType,
    additionalParams,
  );
}

/**
 * Handle OAuth callback
 */
export async function handleOAuthCallback(code: string, state: string) {
  // Validate state parameter
  const stateRecord = await getAndValidateState(state);
  if (!stateRecord) {
    throw new Error("Invalid or expired state parameter");
  }

  const { tenantId, providerId, redirectUrl, codeVerifier, nonce } =
    stateRecord;

  // Get provider
  const provider = await getProviderById(providerId);
  if (!provider) {
    throw new Error("Provider not found");
  }

  // Parse provider config
  const configJson = provider.configJson || "{}";
  const config = JSON.parse(configJson);

  // Get token endpoint - prefer direct field over config
  const tokenEndpoint = provider.tokenEndpoint || config.tokenEndpoint;
  if (!tokenEndpoint) {
    throw new Error("Token endpoint not configured for provider");
  }

  // Prepare additional parameters for token exchange
  const additionalParams: Record<string, string> = {};
  if (codeVerifier) {
    additionalParams.code_verifier = codeVerifier;
  }

  // Exchange code for token
  const appRedirectUri = config.redirectUri || redirectUrl;
  const tokenResponse = await exchangeCodeForToken(
    tokenEndpoint,
    provider.clientId,
    provider.clientSecret,
    code,
    appRedirectUri,
    additionalParams,
  );

  // For OIDC, validate the ID token
  if (provider.isOidc && tokenResponse.id_token) {
    try {
      const jwksUri = provider.jwksUri || config.jwksUri;
      const issuer = provider.issuerUrl || config.issuer;

      if (!jwksUri || !issuer) {
        logger.warn("Missing JWKS URI or issuer for OIDC token validation", {
          providerId: provider.id,
        });
      } else {
        // Validate the ID token
        const idTokenPayload = await validateIdToken(
          tokenResponse.id_token,
          jwksUri,
          provider.clientId,
          issuer,
        );

        // Verify nonce if provided
        if (nonce && idTokenPayload.nonce !== nonce) {
          throw new Error("Invalid nonce in ID token");
        }

        // Extract user info from ID token
        const userInfo = extractUserInfo(
          idTokenPayload,
          provider.provider,
          config.attributeMappings || {},
        );

        // Handle SSO authentication
        const authResult = await handleSSOAuth(
          tenantId,
          provider.provider,
          userInfo.externalId,
          userInfo.email,
          userInfo.name,
          userInfo.profileData,
        );

        // Clean up used state
        await deleteState(state);

        return {
          ...authResult,
          redirectUrl,
        };
      }
    } catch (error) {
      logger.error("Error validating ID token:", {
        error,
        providerId: provider.id,
      });
      // Fall back to userinfo endpoint
    }
  }

  // Get user info endpoint - prefer direct field over config
  const userInfoEndpoint = provider.userInfoEndpoint || config.userInfoEndpoint;
  if (!userInfoEndpoint) {
    throw new Error("User info endpoint not configured for provider");
  }

  // Fetch user profile
  const userProfile = await fetchUserProfile(
    userInfoEndpoint,
    tokenResponse.access_token,
  );

  // Extract user information
  const attributeMappings = config.attributeMappings || {};
  const userInfo = extractUserInfo(
    userProfile,
    provider.provider,
    attributeMappings,
  );

  // Handle SSO authentication
  const authResult = await handleSSOAuth(
    tenantId,
    provider.provider,
    userInfo.externalId,
    userInfo.email,
    userInfo.name,
    userInfo.profileData,
  );

  // Clean up used state
  await deleteState(state);

  return {
    ...authResult,
    redirectUrl,
  };
}

/**
 * Get and validate OAuth state
 */
export async function getAndValidateState(state: string) {
  const now = new Date();
  const result = await db
    .select()
    .from(oauthStates)
    .where(
      and(eq(oauthStates.state, state), sql`${oauthStates.expiresAt} > ${now}`),
    );

  return result[0] || null;
}

/**
 * Verify OAuth state parameter
 */
export async function verifyOAuthState(state: string): Promise<boolean> {
  const stateRecord = await getAndValidateState(state);
  return stateRecord !== null;
}

/**
 * Delete OAuth state
 */
export async function deleteState(state: string) {
  await db.delete(oauthStates).where(eq(oauthStates.state, state));
}

/**
 * Discover and update provider endpoints from OIDC discovery URL
 */
export async function discoverAndUpdateProviderEndpoints(providerId: string) {
  const provider = await getProviderById(providerId);
  if (!provider || !provider.isOidc || !provider.issuerUrl) {
    throw new Error("Provider is not an OIDC provider or missing issuer URL");
  }

  try {
    const discoveryData = await discoverOIDCEndpoints(provider.issuerUrl);

    // Update provider with discovered endpoints
    await updateProvider(providerId, {
      authorizationEndpoint: discoveryData.authorization_endpoint,
      tokenEndpoint: discoveryData.token_endpoint,
      userInfoEndpoint: discoveryData.userinfo_endpoint,
      jwksUri: discoveryData.jwks_uri,
      endSessionEndpoint: discoveryData.end_session_endpoint,
    });

    return true;
  } catch (error) {
    logger.error("Failed to discover OIDC endpoints:", {
      error,
      providerId,
      issuerUrl: provider.issuerUrl,
    });
    throw new Error(
      `Failed to discover OIDC endpoints: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/**
 * Handle OIDC logout
 */
export async function handleLogout(userId: string, providerId: string) {
  const provider = await getProviderById(providerId);
  if (!provider || !provider.isOidc) {
    // For non-OIDC providers, just return null
    return null;
  }

  // Get the end session endpoint
  const endSessionEndpoint = provider.endSessionEndpoint;
  if (!endSessionEndpoint) {
    return null;
  }

  // Create logout URL
  const logoutUrl = new URL(endSessionEndpoint);

  // Parse provider config
  const configJson = provider.configJson || "{}";
  const config = JSON.parse(configJson);

  // Add post_logout_redirect_uri if configured
  if (config.postLogoutRedirectUri) {
    logoutUrl.searchParams.append(
      "post_logout_redirect_uri",
      config.postLogoutRedirectUri,
    );
  }

  return logoutUrl.toString();
}

/**
 * Generate OAuth implicit flow URL
 */
export async function generateImplicitFlowUrl(
  tenantId: string,
  providerId: string,
  redirectUrl: string,
) {
  const provider = await getProviderById(providerId);
  if (!provider || provider.tenantId !== tenantId) {
    throw new Error("Provider not found or does not belong to tenant");
  }

  // Check if provider supports implicit flow
  const supportedFlows = JSON.parse(
    provider.supportedFlows?.toString() || '["authorization_code"]',
  );
  if (!supportedFlows.includes("implicit")) {
    throw new Error("Provider does not support implicit flow");
  }

  // Parse provider config
  const configJson = provider.configJson || "{}";
  const config = JSON.parse(configJson);

  // Get authorization endpoint - prefer direct field over config
  const authorizationEndpoint =
    provider.authorizationEndpoint || config.authorizationEndpoint;
  if (!authorizationEndpoint) {
    throw new Error("Authorization endpoint not configured for provider");
  }

  // Generate state parameter for CSRF protection
  const state = generateOAuthState();

  // Generate nonce for implicit flow
  const nonce = generateOAuthState();

  // Store state in database
  const expiresAt = new Date();
  expiresAt.setMinutes(expiresAt.getMinutes() + 10); // State expires in 10 minutes

  await db.insert(oauthStates).values({
    state,
    tenantId,
    providerId,
    redirectUrl,
    nonce,
    expiresAt,
  });

  // Generate authorization URL
  const scope =
    config.scope ||
    (provider.isOidc ? "openid profile email" : "profile email");
  const responseType = config.implicitResponseType || "token id_token";

  // Use configured redirect URI or fallback
  const appRedirectUri = config.redirectUri || redirectUrl;

  return generateImplicitFlowUrl(
    authorizationEndpoint,
    provider.clientId,
    appRedirectUri,
    scope,
    state,
    responseType,
    nonce,
    config.additionalParams || {},
  );
}

/**
 * Initialize device flow
 */
export async function initializeDeviceFlow(
  tenantId: string,
  providerId: string,
  scope: string = "",
) {
  const provider = await getProviderById(providerId);
  if (!provider || provider.tenantId !== tenantId) {
    throw new Error("Provider not found or does not belong to tenant");
  }

  // Check if provider supports device flow
  const supportedFlows = JSON.parse(
    provider.supportedFlows?.toString() || '["authorization_code"]',
  );
  if (!supportedFlows.includes("device_code")) {
    throw new Error("Provider does not support device flow");
  }

  // Parse provider config
  const configJson = provider.configJson || "{}";
  const config = JSON.parse(configJson);

  // Get device authorization endpoint
  const deviceAuthorizationEndpoint =
    provider.deviceAuthorizationEndpoint || config.deviceAuthorizationEndpoint;
  if (!deviceAuthorizationEndpoint) {
    throw new Error(
      "Device authorization endpoint not configured for provider",
    );
  }

  // Use scope from parameter or config or default
  const finalScope =
    scope ||
    config.scope ||
    (provider.isOidc ? "openid profile email" : "profile email");

  // Request device code
  const deviceCodeResponse = await requestDeviceCode(
    deviceAuthorizationEndpoint,
    provider.clientId,
    finalScope,
    config.additionalParams || {},
  );

  // Store device code in database
  const expiresAt = new Date();
  expiresAt.setSeconds(
    expiresAt.getSeconds() + deviceCodeResponse.expires_in || 1800,
  );

  await db.insert(oauthDeviceCodes).values({
    deviceCode: deviceCodeResponse.device_code,
    userCode: deviceCodeResponse.user_code,
    verificationUri: deviceCodeResponse.verification_uri,
    verificationUriComplete: deviceCodeResponse.verification_uri_complete,
    tenantId,
    providerId,
    scope: finalScope,
    status: "pending",
    expiresAt,
  });

  return {
    userCode: deviceCodeResponse.user_code,
    verificationUri: deviceCodeResponse.verification_uri,
    verificationUriComplete: deviceCodeResponse.verification_uri_complete,
    expiresIn: deviceCodeResponse.expires_in,
    interval: deviceCodeResponse.interval || 5,
  };
}

/**
 * Check device flow status and complete authentication if authorized
 */
export async function checkDeviceFlowStatus(
  tenantId: string,
  userCode: string,
) {
  // Get device code from database
  const deviceCodeRecord = await db
    .select()
    .from(oauthDeviceCodes)
    .where(
      and(
        eq(oauthDeviceCodes.userCode, userCode),
        eq(oauthDeviceCodes.tenantId, tenantId),
        eq(oauthDeviceCodes.status, "pending"),
      ),
    )
    .limit(1);

  if (!deviceCodeRecord.length) {
    throw new Error("Device code not found or already used");
  }

  const record = deviceCodeRecord[0];

  // Check if expired
  const now = new Date();
  if (now > record.expiresAt) {
    // Update status to expired
    await db
      .update(oauthDeviceCodes)
      .set({ status: "expired", updatedAt: now })
      .where(eq(oauthDeviceCodes.id, record.id));

    throw new Error("Device code expired");
  }

  // Get provider
  const provider = await getProviderById(record.providerId);
  if (!provider) {
    throw new Error("Provider not found");
  }

  // Parse provider config
  const configJson = provider.configJson || "{}";
  const config = JSON.parse(configJson);

  // Get token endpoint
  const tokenEndpoint = provider.tokenEndpoint || config.tokenEndpoint;
  if (!tokenEndpoint) {
    throw new Error("Token endpoint not configured for provider");
  }

  try {
    // Try to exchange device code for token
    const tokenResponse = await pollForDeviceToken(
      tokenEndpoint,
      provider.clientId,
      provider.clientSecret,
      record.deviceCode,
      5,
      config.additionalParams || {},
    );

    // If successful, update status to used
    await db
      .update(oauthDeviceCodes)
      .set({ status: "used", updatedAt: now })
      .where(eq(oauthDeviceCodes.id, record.id));

    // Process user info
    let userInfo;

    // For OIDC, validate and use ID token if available
    if (provider.isOidc && tokenResponse.id_token) {
      try {
        const jwksUri = provider.jwksUri || config.jwksUri;
        const issuer = provider.issuerUrl || config.issuer;

        if (jwksUri && issuer) {
          // Validate the ID token
          const idTokenPayload = await validateIdToken(
            tokenResponse.id_token,
            jwksUri,
            provider.clientId,
            issuer,
          );

          // Extract user info from ID token
          userInfo = extractUserInfo(
            idTokenPayload,
            provider.provider,
            config.attributeMappings || {},
          );
        }
      } catch (error) {
        logger.error("Error validating ID token in device flow:", {
          error: error instanceof Error ? error.message : "Unknown error",
          stack: error instanceof Error ? error.stack : undefined,
        });
        // Fall back to userinfo endpoint
      }
    }

    // If we don't have user info from ID token, use userinfo endpoint
    if (!userInfo) {
      // Get user info endpoint
      const userInfoEndpoint =
        provider.userInfoEndpoint || config.userInfoEndpoint;
      if (!userInfoEndpoint) {
        throw new Error("User info endpoint not configured for provider");
      }

      // Fetch user profile
      const userProfile = await fetchUserProfile(
        userInfoEndpoint,
        tokenResponse.access_token,
      );

      // Extract user information
      const attributeMappings = config.attributeMappings || {};
      userInfo = extractUserInfo(
        userProfile,
        provider.provider,
        attributeMappings,
      );
    }

    // Handle SSO authentication
    const authResult = await handleSSOAuth(
      tenantId,
      provider.provider,
      userInfo.externalId,
      userInfo.email,
      userInfo.name,
      userInfo.profileData,
    );

    // Update device code record with user ID
    if (authResult.user && authResult.user.id) {
      await db
        .update(oauthDeviceCodes)
        .set({ userId: authResult.user.id })
        .where(eq(oauthDeviceCodes.id, record.id));
    }

    return {
      status: "authorized",
      user: authResult.user,
      token: authResult.token,
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "authorization_pending") {
        return { status: "pending" };
      } else if (error.message === "slow_down") {
        return { status: "pending", slowDown: true };
      } else {
        throw error;
      }
    }
    throw error;
  }
}

/**
 * Handle implicit flow callback
 */
export async function handleImplicitCallback(
  state: string,
  accessToken: string,
  idToken?: string,
) {
  // Validate state parameter
  const stateRecord = await getAndValidateState(state);
  if (!stateRecord) {
    throw new Error("Invalid or expired state parameter");
  }

  const { tenantId, providerId, redirectUrl, nonce } = stateRecord;

  // Get provider
  const provider = await getProviderById(providerId);
  if (!provider) {
    throw new Error("Provider not found");
  }

  // Parse provider config
  const configJson = provider.configJson || "{}";
  const config = JSON.parse(configJson);

  // Process user info
  let userInfo;

  // For OIDC, validate and use ID token if available
  if (provider.isOidc && idToken) {
    try {
      const jwksUri = provider.jwksUri || config.jwksUri;
      const issuer = provider.issuerUrl || config.issuer;

      if (!jwksUri || !issuer) {
        logger.warn("Missing JWKS URI or issuer for OIDC token validation");
      } else {
        // Validate the ID token
        const idTokenPayload = await validateIdToken(
          idToken,
          jwksUri,
          provider.clientId,
          issuer,
        );

        // Verify nonce if provided
        if (nonce && idTokenPayload.nonce !== nonce) {
          throw new Error("Invalid nonce in ID token");
        }

        // Extract user info from ID token
        userInfo = extractUserInfo(
          idTokenPayload,
          provider.provider,
          config.attributeMappings || {},
        );
      }
    } catch (error) {
      logger.error("Error validating ID token:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
      });
      // Fall back to userinfo endpoint
    }
  }

  // If we don't have user info from ID token, use userinfo endpoint
  if (!userInfo) {
    // Get user info endpoint
    const userInfoEndpoint =
      provider.userInfoEndpoint || config.userInfoEndpoint;
    if (!userInfoEndpoint) {
      throw new Error("User info endpoint not configured for provider");
    }

    // Fetch user profile
    const userProfile = await fetchUserProfile(userInfoEndpoint, accessToken);

    // Extract user information
    const attributeMappings = config.attributeMappings || {};
    userInfo = extractUserInfo(
      userProfile,
      provider.provider,
      attributeMappings,
    );
  }

  // Handle SSO authentication
  const authResult = await handleSSOAuth(
    tenantId,
    provider.provider,
    userInfo.externalId,
    userInfo.email,
    userInfo.name,
    userInfo.profileData,
  );

  // Clean up used state
  await deleteState(state);

  return {
    ...authResult,
    redirectUrl,
  };
}

/**
 * Revoke OAuth token
 */
export async function revokeToken(
  providerId: string,
  token: string,
  tokenType: "access_token" | "refresh_token" = "access_token",
): Promise<boolean> {
  const provider = await getProviderById(providerId);
  if (!provider) {
    throw new Error("Provider not found");
  }

  // Parse provider config
  const configJson = provider.configJson || "{}";
  const config = JSON.parse(configJson);

  // Get revocation endpoint
  const revocationEndpoint =
    provider.revocationEndpoint || config.revocationEndpoint;
  if (!revocationEndpoint) {
    throw new Error("Revocation endpoint not configured for provider");
  }

  return await revokeToken(
    revocationEndpoint,
    provider.clientId,
    provider.clientSecret,
    token,
    tokenType,
  );
}

/**
 * Refresh an access token
 */
export async function refreshAccessToken(
  providerId: string,
  refreshToken: string,
): Promise<any> {
  const provider = await getProviderById(providerId);
  if (!provider) {
    throw new Error("Provider not found");
  }

  // Parse provider config
  const configJson = provider.configJson || "{}";
  const config = JSON.parse(configJson);

  // Get token endpoint
  const tokenEndpoint = provider.tokenEndpoint || config.tokenEndpoint;
  if (!tokenEndpoint) {
    throw new Error("Token endpoint not configured for provider");
  }

  return await refreshAccessToken(
    tokenEndpoint,
    provider.clientId,
    provider.clientSecret,
    refreshToken,
    config.scope || "",
    config.additionalParams || {},
  );
}

/**
 * Get supported flows for a provider
 */
export async function getProviderSupportedFlows(
  providerId: string,
): Promise<string[]> {
  const provider = await getProviderById(providerId);
  if (!provider) {
    throw new Error("Provider not found");
  }

  return JSON.parse(
    provider.supportedFlows?.toString() || '["authorization_code"]',
  );
}

/**
 * Update supported flows for a provider
 */
export async function updateProviderSupportedFlows(
  providerId: string,
  flows: string[],
): Promise<boolean> {
  try {
    const provider = await getProviderById(providerId);
    if (!provider) {
      return false;
    }

    const config = provider.configJson ? JSON.parse(provider.configJson) : {};
    config.supportedFlows = flows;

    const updatedProvider = await updateProvider(providerId, {
      configJson: JSON.stringify(config),
    });

    return !!updatedProvider;
  } catch (error) {
    logger.error("Failed to update provider supported flows:", {
      error,
      providerId,
      flows,
    });
    return false;
  }
}

/**
 * Get providers for a tenant - alias for getProvidersByTenantId
 */
export async function getProviders(tenantId: string) {
  return await getProvidersByTenantId(tenantId);
}

/**
 * Initialize OAuth flow - wrapper for generateAuthorizationUrl
 */
export async function initializeOAuthFlow(
  providerId: string,
  redirectUrl: string,
  tenantId: string,
): Promise<string> {
  const authUrl = await generateAuthorizationUrl(
    tenantId,
    providerId,
    redirectUrl,
  );
  return authUrl;
}
