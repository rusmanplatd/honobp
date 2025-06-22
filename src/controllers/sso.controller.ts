import type { Context } from 'hono';
import { SSOService } from '../services/sso.service';
import { TenantService } from '../services/tenant.service';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';

const ssoService = new SSOService();
const tenantService = new TenantService();

// Validation schemas
const ssoProviderSchema = z.object({
  name: z.string().min(3).max(50),
  provider: z.string().min(3).max(50),
  clientId: z.string().min(3).max(255),
  clientSecret: z.string().min(3).max(255),
  configJson: z.string().optional(),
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

// Routes
export const ssoRoutes = new OpenAPIHono()
  // Get all SSO providers for current tenant
  .get('/', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    const providers = await ssoService.getProvidersByTenantId(tenantId);
    
    // Remove sensitive data
    const safeProviders = providers.map(provider => ({
      id: provider.id,
      name: provider.name,
      provider: provider.provider,
      active: provider.active,
      createdAt: provider.createdAt,
      updatedAt: provider.updatedAt,
    }));
    
    return c.json({ success: true, data: safeProviders });
  })
  
  // Get SSO provider by ID
  .get('/:id', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    const id = parseInt(c.req.param('id'));
    const provider = await ssoService.getProviderById(id);
    
    if (!provider || provider.tenantId !== tenantId) {
      return c.json({ success: false, message: 'Provider not found' }, 404);
    }
    
    // Remove sensitive data
    const safeProvider = {
      id: provider.id,
      name: provider.name,
      provider: provider.provider,
      active: provider.active,
      createdAt: provider.createdAt,
      updatedAt: provider.updatedAt,
    };
    
    return c.json({ success: true, data: safeProvider });
  })
  
  // Create SSO provider
  .post('/', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    try {
      const data = await c.req.json();
      
      // Validate required fields
      if (!data.name || !data.provider || !data.clientId || !data.clientSecret) {
        return c.json({ 
          success: false, 
          message: 'Missing required fields: name, provider, clientId, clientSecret' 
        }, 400);
      }
      
      const provider = await ssoService.createProvider({
        ...data,
        tenantId,
      });
      
      if (!provider) {
        return c.json({ success: false, message: 'Failed to create SSO provider' }, 500);
      }
      
      // Remove sensitive data
      const safeProvider = {
        id: provider.id,
        name: provider.name,
        provider: provider.provider,
        active: provider.active,
        createdAt: provider.createdAt,
        updatedAt: provider.updatedAt,
      };
      
      return c.json({ success: true, data: safeProvider }, 201);
    } catch (error) {
      console.error('Error creating SSO provider:', error);
      return c.json({ success: false, message: 'Failed to create SSO provider' }, 500);
    }
  })
  
  // Update SSO provider
  .put('/:id', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    const id = parseInt(c.req.param('id'));
    const provider = await ssoService.getProviderById(id);
    
    if (!provider || provider.tenantId !== tenantId) {
      return c.json({ success: false, message: 'Provider not found' }, 404);
    }
    
    try {
      const data = await c.req.json();
      
      const updatedProvider = await ssoService.updateProvider(id, data);
      
      if (!updatedProvider) {
        return c.json({ success: false, message: 'Failed to update SSO provider' }, 500);
      }
      
      // Remove sensitive data
      const safeProvider = {
        id: updatedProvider.id,
        name: updatedProvider.name,
        provider: updatedProvider.provider,
        active: updatedProvider.active,
        createdAt: updatedProvider.createdAt,
        updatedAt: updatedProvider.updatedAt,
      };
      
      return c.json({ success: true, data: safeProvider });
    } catch (error) {
      console.error('Error updating SSO provider:', error);
      return c.json({ success: false, message: 'Failed to update SSO provider' }, 500);
    }
  })
  
  // Delete SSO provider
  .delete('/:id', async (c) => {
    const tenantId = c.get('tenantId');
    if (!tenantId) {
      return c.json({ success: false, message: 'Tenant not found' }, 404);
    }
    
    const id = parseInt(c.req.param('id'));
    const provider = await ssoService.getProviderById(id);
    
    if (!provider || provider.tenantId !== tenantId) {
      return c.json({ success: false, message: 'Provider not found' }, 404);
    }
    
    await ssoService.deleteProvider(id);
    
    return c.json({ success: true, message: 'SSO provider deleted successfully' });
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
      console.error('Error authenticating with SSO:', error);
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
      console.error('Error initializing OAuth flow:', error);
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
      console.error('Error handling OAuth callback:', error);
      return c.json({ 
        success: false, 
        message: error instanceof Error ? error.message : 'Failed to handle OAuth callback' 
      }, 500);
    }
  }); 