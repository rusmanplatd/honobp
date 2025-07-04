import type { Context } from "hono";
import * as ssoService from "../services/sso.service";
import * as tenantService from "../services/tenant.service";
import { logger } from "../utils/observability";
import { validateRequestAndThrow } from "../utils/validator";
import {
  successResponse,
  createdResponse,
  handleControllerError,
  notFoundResponse,
} from "../utils/responseUtils";
import {
  ssoProviderSchema,
  ssoAuthSchema,
  oauthInitSchema,
  oauthCallbackSchema,
  implicitCallbackSchema,
  deviceFlowInitSchema,
  deviceFlowCheckSchema,
  oidcDiscoverySchema,
  tokenRevokeSchema,
  tokenRefreshSchema,
  supportedFlowsSchema,
  ssoProviderResponseSchema,
  ssoProvidersResponseSchema,
  oauthInitResponseSchema,
  oauthCallbackResponseSchema,
  deviceFlowInitResponseSchema,
  deviceFlowCheckResponseSchema,
  tokenRevokeResponseSchema,
  tokenRefreshResponseSchema,
  errorResponseSchema,
} from "../schemas/sso.schema";

/**
 * Get all SSO providers for the current tenant
 */
export async function getProviders(c: Context) {
  try {
    const tenantId = c.get("tenantId");

    const providers = await ssoService.getProviders(tenantId);

    const mappedProviders = providers.map((provider) => ({
      id: provider.id,
      name: provider.name,
      provider: provider.provider,
      clientId: provider.clientId,
      isOidc: provider.isOidc,
      issuerUrl: provider.issuerUrl,
      supportedFlows: provider.supportedFlows,
    }));

    return successResponse(c, { providers: mappedProviders });
  } catch (error) {
    return handleControllerError(c, error, "SSO providers");
  }
}

/**
 * Create a new SSO provider for the current tenant
 */
export async function createProvider(c: Context) {
  try {
    const tenantId = c.get("tenantId");
    const providerData = await validateRequestAndThrow(c, ssoProviderSchema);

    const provider = await ssoService.createProvider({
      ...providerData,
      tenantId,
    });

    return createdResponse(c, provider);
  } catch (error) {
    return handleControllerError(c, error, "SSO provider creation");
  }
}

/**
 * Get an SSO provider by ID
 */
export async function getProviderById(c: Context) {
  try {
    const tenantId = c.get("tenantId");
    const providerId = c.req.param("providerId");

    const provider = await ssoService.getProviderById(providerId);

    if (!provider) {
      return notFoundResponse(c, "SSO provider not found");
    }

    return successResponse(c, { provider });
  } catch (error) {
    return handleControllerError(c, error, "SSO provider");
  }
}

/**
 * Update an existing SSO provider
 */
export async function updateProvider(c: Context) {
  try {
    const tenantId = c.get("tenantId");
    const providerId = c.req.param("providerId");
    const providerData = await validateRequestAndThrow(c, ssoProviderSchema);

    const provider = await ssoService.updateProvider(providerId, providerData);

    if (!provider) {
      return notFoundResponse(c, "SSO provider not found");
    }

    return successResponse(c, { provider });
  } catch (error) {
    return handleControllerError(c, error, "SSO provider update");
  }
}

/**
 * Delete an SSO provider
 */
export async function deleteProvider(c: Context) {
  try {
    const tenantId = c.get("tenantId");
    const providerId = c.req.param("providerId");

    const deleted = await ssoService.deleteProvider(providerId);

    if (!deleted) {
      return notFoundResponse(c, "SSO provider not found");
    }

    return successResponse(c, { message: "SSO provider deleted successfully" });
  } catch (error) {
    return handleControllerError(c, error, "SSO provider deletion");
  }
}

/**
 * Initialize an OAuth flow with a provider
 */
export async function initializeOAuthFlow(c: Context) {
  try {
    const { providerId, redirectUrl } = await validateRequestAndThrow(
      c,
      oauthInitSchema,
    );
    const tenantId = c.get("tenantId");

    const authUrl = await ssoService.initializeOAuthFlow(
      providerId,
      redirectUrl,
      tenantId,
    );

    return successResponse(c, { authorizationUrl: authUrl });
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      return notFoundResponse(c, "SSO provider not found");
    }
    return handleControllerError(c, error, "OAuth flow initialization");
  }
}

/**
 * Handle OAuth callback after user authentication
 */
export async function handleOAuthCallback(c: Context) {
  try {
    const { code, state } = await validateRequestAndThrow(
      c,
      oauthCallbackSchema,
    );
    const tenantId = c.get("tenantId");

    const result = await ssoService.handleOAuthCallback(code, state);

    return successResponse(c, result);
  } catch (error) {
    return handleControllerError(c, error, "OAuth callback");
  }
}
