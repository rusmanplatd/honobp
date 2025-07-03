import type { Context } from 'hono';
import * as ssoService from '../services/sso.service';
import * as tenantService from '../services/tenant.service';
import { HTTPException } from 'hono/http-exception';
import { logger } from '../utils/observability';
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
  errorResponseSchema
} from '../schemas/sso.schema';

// Controller functions
export async function getProviders(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    
    const providers = await ssoService.getProviders(tenantId);
    
    return c.json({
      success: true,
      providers: providers.map(provider => ({
        id: provider.id,
        name: provider.name,
        provider: provider.provider,
        clientId: provider.clientId,
        isOidc: provider.isOidc,
        issuerUrl: provider.issuerUrl,
        supportedFlows: provider.supportedFlows,
      })),
    });
  } catch (error) {
    logger.error('Error getting SSO providers', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to get SSO providers' });
  }
}

export async function createProvider(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    const providerData = await c.req.json();
    
    const provider = await ssoService.createProvider({
      ...providerData,
      tenantId,
    });
    
    return c.json({
      success: true,
      provider,
    }, 201);
  } catch (error) {
    logger.error('Error creating SSO provider', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    if (error instanceof HTTPException) {
      throw error;
    }
    
    throw new HTTPException(500, { message: 'Failed to create SSO provider' });
  }
}

export async function getProviderById(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    const providerId = Number(c.req.param('providerId'));
    
    const provider = await ssoService.getProviderById(providerId, tenantId);
    
    if (!provider) {
      return c.json({
        success: false,
        message: 'SSO provider not found',
      }, 404);
    }
    
    return c.json({
      success: true,
      provider,
    });
  } catch (error) {
    logger.error('Error getting SSO provider', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to get SSO provider' });
  }
}

export async function updateProvider(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    const providerId = Number(c.req.param('providerId'));
    const providerData = await c.req.json();
    
    const provider = await ssoService.updateProvider(providerId, {
      ...providerData,
      tenantId,
    });
    
    if (!provider) {
      return c.json({
        success: false,
        message: 'SSO provider not found',
      }, 404);
    }
    
    return c.json({
      success: true,
      provider,
    });
  } catch (error) {
    logger.error('Error updating SSO provider', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to update SSO provider' });
  }
}

export async function deleteProvider(c: Context) {
  try {
    const tenantId = c.get('tenantId');
    const providerId = Number(c.req.param('providerId'));
    
    const deleted = await ssoService.deleteProvider(providerId, tenantId);
    
    if (!deleted) {
      return c.json({
        success: false,
        message: 'SSO provider not found',
      }, 404);
    }
    
    return c.json({
      success: true,
      message: 'SSO provider deleted successfully',
    });
  } catch (error) {
    logger.error('Error deleting SSO provider', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to delete SSO provider' });
  }
}

export async function initializeOAuthFlow(c: Context) {
  try {
    const { providerId, redirectUrl } = await c.req.json();
    const tenantId = c.get('tenantId');
    
    const authUrl = await ssoService.initializeOAuthFlow(providerId, redirectUrl, tenantId);
    
    return c.json({
      success: true,
      authorizationUrl: authUrl,
    });
  } catch (error) {
    logger.error('Error initializing OAuth flow', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    if (error instanceof HTTPException) {
      throw error;
    }
    
    if (error instanceof Error && error.message.includes('not found')) {
      return c.json({
        success: false,
        message: 'SSO provider not found',
      }, 404);
    }
    
    throw new HTTPException(500, { message: 'Failed to initialize OAuth flow' });
  }
}

export async function handleOAuthCallback(c: Context) {
  try {
    const { code, state } = await c.req.json();
    const tenantId = c.get('tenantId');
    
    const result = await ssoService.handleOAuthCallback(code, state, tenantId);
    
    return c.json({
      success: true,
      ...result,
    });
  } catch (error) {
    logger.error('Error processing OAuth callback', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to process OAuth callback',
    }, 400);
  }
}
