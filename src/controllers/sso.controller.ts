import type { Context } from 'hono';
import { SSOService } from '../services/sso.service';
import { TenantService } from '../services/tenant.service';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { logger } from '../utils/observability';

const ssoService = new SSOService();
const tenantService = new TenantService();

// Validation schemas
const ssoProviderSchema = z.object({
  name: z.string().min(3).max(50),
  provider: z.string().min(3).max(50),
  clientId: z.string().min(3).max(255),
  clientSecret: z.string().min(3).max(255),
  configJson: z.string().optional(),
  isOidc: z.boolean().optional(),
  issuerUrl: z.string().url().optional(),
  supportedFlows: z.array(z.string()).optional(),
});

const ssoAuthSchema = z.object({
  provider: z.string(),
  externalId: z.string(),
  email: z.string().email(),
  name: z.string(),
  profileData: z.record(z.any()).optional(),
});

const oauthInitSchema = z.object({
  providerId: z.number(),
  redirectUrl: z.string().url(),
});

const oauthCallbackSchema = z.object({
  code: z.string(),
  state: z.string(),
});

const implicitCallbackSchema = z.object({
  state: z.string(),
  access_token: z.string(),
  id_token: z.string().optional(),
});

const deviceFlowInitSchema = z.object({
  providerId: z.number(),
  scope: z.string().optional(),
});

const deviceFlowCheckSchema = z.object({
  userCode: z.string(),
});

const oidcDiscoverySchema = z.object({
  issuerUrl: z.string().url(),
});

const tokenRevokeSchema = z.object({
  token: z.string(),
  tokenType: z.enum(['access_token', 'refresh_token']).optional(),
});

const tokenRefreshSchema = z.object({
  refreshToken: z.string(),
});

const supportedFlowsSchema = z.object({
  flows: z.array(z.string()),
});

// Routes
export const ssoRoutes = new OpenAPIHono()
  // Get all SSO providers for a tenant
  .get('/', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    try {
      const providers = await ssoService.getProvidersByTenantId(tenantId);
      
      // Remove sensitive information
      const sanitizedProviders = providers.map(provider => {
        const sanitized = Object.assign({}, provider);
        delete (sanitized as any).clientSecret;
        return sanitized;
      });
      
      return c.json({ success: true, data: sanitizedProviders });
    } catch (error) {
      logger.error('Error fetching SSO providers', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId
      });
      return c.json({ success: false, message: 'Failed to fetch SSO providers' }, 500);
    }
  })
  
  // Get SSO provider by ID
  .get('/:id', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    const id = parseInt(c.req.param('id'), 10);
    if (isNaN(id)) {
      return c.json({ success: false, message: 'Invalid provider ID' }, 400);
    }
    
    try {
      const provider = await ssoService.getProviderById(id);
      
      if (!provider || provider.tenantId !== tenantId) {
        return c.json({ success: false, message: 'Provider not found' }, 404);
      }
      
      // Remove sensitive information
      const sanitized = Object.assign({}, provider);
      delete (sanitized as any).clientSecret;
      
      return c.json({ success: true, data: sanitized });
    } catch (error) {
      logger.error('Error fetching SSO provider', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
        providerId: id
      });
      return c.json({ success: false, message: 'Failed to fetch SSO provider' }, 500);
    }
  })
  
  // Create SSO provider
  .post('/', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    try {
      const data = await c.req.json();
      
      // Validate provider data
      const validationResult = ssoProviderSchema.safeParse(data);
      if (!validationResult.success) {
        return c.json({ 
          success: false, 
          message: 'Invalid provider data', 
          errors: validationResult.error.errors 
        }, 400);
      }
      
      const provider = await ssoService.createProvider({
        ...data,
        tenantId,
      });
      
      // Remove sensitive information from response
      const sanitized = Object.assign({}, provider);
      delete (sanitized as any).clientSecret;
      
      return c.json({ success: true, data: sanitized });
    } catch (error) {
      logger.error('Error creating SSO provider', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to create SSO provider' 
      }, 500);
    }
  })
  
  // Update SSO provider
  .put('/:id', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    const id = parseInt(c.req.param('id'), 10);
    if (isNaN(id)) {
      return c.json({ success: false, message: 'Invalid provider ID' }, 400);
    }
    
    try {
      // Check if provider exists and belongs to tenant
      const existingProvider = await ssoService.getProviderById(id);
      if (!existingProvider || existingProvider.tenantId !== tenantId) {
        return c.json({ success: false, message: 'Provider not found' }, 404);
      }
      
      const data = await c.req.json();
      
      // Update provider
      const provider = await ssoService.updateProvider(id, data);
      
      if (!provider) {
        return c.json({ success: false, message: 'Failed to update provider' }, 500);
      }
      
      // Remove sensitive information from response
      const sanitized = Object.assign({}, provider);
      delete (sanitized as any).clientSecret;
      
      return c.json({ success: true, data: sanitized });
    } catch (error) {
      logger.error('Error updating SSO provider', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
        providerId: id
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to update SSO provider' 
      }, 500);
    }
  })
  
  // Delete SSO provider
  .delete('/:id', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    const id = parseInt(c.req.param('id'), 10);
    if (isNaN(id)) {
      return c.json({ success: false, message: 'Invalid provider ID' }, 400);
    }
    
    try {
      // Check if provider exists and belongs to tenant
      const existingProvider = await ssoService.getProviderById(id);
      if (!existingProvider || existingProvider.tenantId !== tenantId) {
        return c.json({ success: false, message: 'Provider not found' }, 404);
      }
      
      // Delete provider
      const result = await ssoService.deleteProvider(id);
      
      return c.json({ success: true, data: result });
    } catch (error) {
      logger.error('Error deleting SSO provider', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
        providerId: id
      });
      return c.json({ success: false, message: 'Failed to delete SSO provider' }, 500);
    }
  })
  
  // Authenticate with SSO
  .post('/auth', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    try {
      const data = await c.req.json();
      
      // Validate required fields
      if (!data.provider || !data.externalId || !data.email || !data.name) {
        return c.json({ 
          success: false, 
          message: 'Missing required fields: provider, externalId, email, name' 
        }, 400);
      }
      
      // Check if the provider is configured for this tenant
      const provider = await ssoService.getProviderByName(tenantId, data.provider);
      if (!provider) {
        return c.json({ 
          success: false, 
          message: `SSO provider ${data.provider} is not configured for this tenant` 
        }, 400);
      }
      
      const result = await ssoService.handleSSOAuth(
        tenantId,
        data.provider,
        data.externalId,
        data.email,
        data.name,
        data.profileData || {}
      );
      
      return c.json({ 
        success: true, 
        data: {
          user: {
            id: result.user.id,
            name: result.user.name,
            email: result.user.email,
          },
          token: result.token,
        }
      });
    } catch (error) {
      logger.error('Error authenticating with SSO', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId
      });
      return c.json({ success: false, message: 'Authentication failed' }, 500);
    }
  })
  
  // Initialize OAuth flow
  .post('/oauth/init', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    try {
      const data = await c.req.json();
      
      // Validate required fields
      if (!data.providerId || !data.redirectUrl) {
        return c.json({ 
          success: false, 
          message: 'Missing required fields: providerId, redirectUrl' 
        }, 400);
      }
      
      const authUrl = await ssoService.generateAuthorizationUrl(
        tenantId,
        data.providerId,
        data.redirectUrl
      );
      
      return c.json({ 
        success: true, 
        data: {
          authUrl,
        }
      });
    } catch (error) {
      logger.error('Error initializing OAuth flow', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to initialize OAuth flow' 
      }, 500);
    }
  })
  
  // Handle OAuth callback
  .post('/oauth/callback', async (c) => {
    try {
      const data = await c.req.json();
      
      // Validate required fields
      if (!data.code || !data.state) {
        return c.json({ 
          success: false, 
          message: 'Missing required fields: code, state' 
        }, 400);
      }
      
      const result = await ssoService.handleOAuthCallback(
        data.code,
        data.state
      );
      
      return c.json({ 
        success: true, 
        data: {
          user: {
            id: result.user.id,
            name: result.user.name,
            email: result.user.email,
          },
          token: result.token,
          redirectUrl: result.redirectUrl,
        }
      });
    } catch (error) {
      logger.error('Error handling OAuth callback', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to handle OAuth callback' 
      }, 500);
    }
  })
  
  // Discover OIDC endpoints
  .post('/oidc/discover', async (c) => {
    try {
      const data = await c.req.json();
      
      // Validate required fields
      if (!data.issuerUrl) {
        return c.json({ 
          success: false, 
          message: 'Missing required field: issuerUrl' 
        }, 400);
      }
      
      // Import the discovery function
      const { discoverOIDCEndpoints } = await import('../utils/oauth');
      
      // Discover endpoints
      const discoveryData = await discoverOIDCEndpoints(data.issuerUrl);
      
      return c.json({ 
        success: true, 
        data: discoveryData
      });
    } catch (error) {
      logger.error('Error discovering OIDC endpoints', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to discover OIDC endpoints' 
      }, 500);
    }
  })
  
  // Refresh provider endpoints from discovery URL
  .post('/:id/refresh-endpoints', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    const id = parseInt(c.req.param('id'), 10);
    if (isNaN(id)) {
      return c.json({ success: false, message: 'Invalid provider ID' }, 400);
    }
    
    try {
      // Check if provider exists and belongs to tenant
      const existingProvider = await ssoService.getProviderById(id);
      if (!existingProvider || existingProvider.tenantId !== tenantId) {
        return c.json({ success: false, message: 'Provider not found' }, 404);
      }
      
      // Check if provider is OIDC
      if (!existingProvider.isOidc) {
        return c.json({ 
          success: false, 
          message: 'Provider is not an OIDC provider' 
        }, 400);
      }
      
      // Refresh endpoints
      await ssoService.discoverAndUpdateProviderEndpoints(id);
      
      // Get updated provider
      const provider = await ssoService.getProviderById(id);
      
      if (!provider) {
        return c.json({ success: false, message: 'Failed to refresh provider endpoints' }, 500);
      }
      
      // Remove sensitive information from response
      const sanitized = Object.assign({}, provider);
      delete (sanitized as any).clientSecret;
      
      return c.json({ success: true, data: sanitized });
    } catch (error) {
      logger.error('Error refreshing provider endpoints', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
        providerId: id
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to refresh provider endpoints' 
      }, 500);
    }
  })
  
  // Handle OIDC logout
  .post('/logout/:id', async (c) => {
    const userId = c.get('userId');
    if (!userId) {
      return c.json({ success: false, message: 'User not authenticated' }, 401);
    }
    
    const id = parseInt(c.req.param('id'), 10);
    if (isNaN(id)) {
      return c.json({ success: false, message: 'Invalid provider ID' }, 400);
    }
    
    try {
      // Get logout URL
      const logoutUrl = await ssoService.handleLogout(userId, id);
      
      if (!logoutUrl) {
        return c.json({ 
          success: false, 
          message: 'Logout not supported for this provider' 
        }, 400);
      }
      
      return c.json({ 
        success: true, 
        data: {
          logoutUrl,
        }
      });
    } catch (error) {
      logger.error('Error handling OIDC logout', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        providerId: id
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to handle OIDC logout' 
      }, 500);
    }
  })
  
  // Initialize OAuth implicit flow
  .post('/oauth/implicit', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    try {
      const data = await c.req.json();
      
      // Validate required fields
      if (!data.providerId || !data.redirectUrl) {
        return c.json({ 
          success: false, 
          message: 'Missing required fields: providerId, redirectUrl' 
        }, 400);
      }
      
      const authUrl = await ssoService.generateImplicitFlowUrl(
        tenantId,
        data.providerId,
        data.redirectUrl
      );
      
      return c.json({ 
        success: true, 
        data: {
          authUrl,
        }
      });
    } catch (error) {
      logger.error('Error initializing OAuth implicit flow', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to initialize OAuth implicit flow' 
      }, 500);
    }
  })
  
  // Handle OAuth implicit flow callback
  .post('/oauth/implicit/callback', async (c) => {
    try {
      const data = await c.req.json();
      
      // Validate required fields
      if (!data.state || !data.access_token) {
        return c.json({ 
          success: false, 
          message: 'Missing required fields: state, access_token' 
        }, 400);
      }
      
      const result = await ssoService.handleImplicitCallback(
        data.state,
        data.access_token,
        data.id_token
      );
      
      return c.json({ 
        success: true, 
        data: {
          user: {
            id: result.user.id,
            name: result.user.name,
            email: result.user.email,
          },
          token: result.token,
          redirectUrl: result.redirectUrl,
        }
      });
    } catch (error) {
      logger.error('Error handling OAuth implicit callback', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to handle OAuth implicit callback' 
      }, 500);
    }
  })
  
  // Initialize device flow
  .post('/device/init', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    try {
      const data = await c.req.json();
      
      // Validate required fields
      if (!data.providerId) {
        return c.json({ 
          success: false, 
          message: 'Missing required field: providerId' 
        }, 400);
      }
      
      const result = await ssoService.initializeDeviceFlow(
        tenantId,
        data.providerId,
        data.scope
      );
      
      return c.json({ 
        success: true, 
        data: result
      });
    } catch (error) {
      logger.error('Error initializing device flow', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to initialize device flow' 
      }, 500);
    }
  })
  
  // Check device flow status
  .post('/device/check', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    try {
      const data = await c.req.json();
      
      // Validate required fields
      if (!data.userCode) {
        return c.json({ 
          success: false, 
          message: 'Missing required field: userCode' 
        }, 400);
      }
      
      const result = await ssoService.checkDeviceFlowStatus(
        tenantId,
        data.userCode
      );
      
      return c.json({ 
        success: true, 
        data: result
      });
    } catch (error) {
      logger.error('Error checking device flow status', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to check device flow status' 
      }, 500);
    }
  })
  
  // Revoke OAuth token
  .post('/token/revoke', async (c) => {
    try {
      const data = await c.req.json();
      
      // Validate required fields
      if (!data.token || !data.providerId) {
        return c.json({ 
          success: false, 
          message: 'Missing required fields: token, providerId' 
        }, 400);
      }
      
      const result = await ssoService.revokeToken(
        data.providerId,
        data.token,
        data.tokenType || 'access_token'
      );
      
      return c.json({ 
        success: true, 
        data: {
          revoked: result
        }
      });
    } catch (error) {
      logger.error('Error revoking token', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to revoke token' 
      }, 500);
    }
  })
  
  // Refresh OAuth token
  .post('/token/refresh', async (c) => {
    try {
      const data = await c.req.json();
      
      // Validate required fields
      if (!data.refreshToken || !data.providerId) {
        return c.json({ 
          success: false, 
          message: 'Missing required fields: refreshToken, providerId' 
        }, 400);
      }
      
      const result = await ssoService.refreshAccessToken(
        data.providerId,
        data.refreshToken
      );
      
      return c.json({ 
        success: true, 
        data: result
      });
    } catch (error) {
      logger.error('Error refreshing token', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to refresh token' 
      }, 500);
    }
  })
  
  // Get supported flows for a provider
  .get('/:id/flows', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    const id = parseInt(c.req.param('id'), 10);
    if (isNaN(id)) {
      return c.json({ success: false, message: 'Invalid provider ID' }, 400);
    }
    
    try {
      // Check if provider exists and belongs to tenant
      const existingProvider = await ssoService.getProviderById(id);
      if (!existingProvider || existingProvider.tenantId !== tenantId) {
        return c.json({ success: false, message: 'Provider not found' }, 404);
      }
      
      const flows = await ssoService.getProviderSupportedFlows(id);
      
      return c.json({ 
        success: true, 
        data: {
          flows
        }
      });
    } catch (error) {
      logger.error('Error getting supported flows', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
        providerId: id
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to get supported flows' 
      }, 500);
    }
  })
  
  // Update supported flows for a provider
  .put('/:id/flows', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    const id = parseInt(c.req.param('id'), 10);
    if (isNaN(id)) {
      return c.json({ success: false, message: 'Invalid provider ID' }, 400);
    }
    
    try {
      // Check if provider exists and belongs to tenant
      const existingProvider = await ssoService.getProviderById(id);
      if (!existingProvider || existingProvider.tenantId !== tenantId) {
        return c.json({ success: false, message: 'Provider not found' }, 404);
      }
      
      const data = await c.req.json();
      
      // Validate required fields
      if (!data.flows || !Array.isArray(data.flows)) {
        return c.json({ 
          success: false, 
          message: 'Missing required field: flows (array)' 
        }, 400);
      }
      
      await ssoService.updateProviderSupportedFlows(id, data.flows);
      
      return c.json({ 
        success: true, 
        data: {
          flows: data.flows
        }
      });
    } catch (error) {
      logger.error('Error updating supported flows', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
        providerId: id
      });
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to update supported flows' 
      }, 500);
    }
  }); 