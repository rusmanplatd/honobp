import type { Context } from 'hono';
import { SSOService } from '../services/sso.service';
import { TenantService } from '../services/tenant.service';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { logger } from '../utils/observability';
import { HTTPException } from 'hono/http-exception';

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

// Response schemas
const ssoProviderResponseSchema = z.object({
  success: z.boolean(),
  provider: z.object({
    id: z.number(),
    name: z.string(),
    provider: z.string(),
    clientId: z.string(),
    configJson: z.string().nullable(),
    isOidc: z.boolean(),
    issuerUrl: z.string().nullable(),
    supportedFlows: z.array(z.string()).nullable(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  }),
});

const ssoProvidersResponseSchema = z.object({
  success: z.boolean(),
  providers: z.array(z.object({
    id: z.number(),
    name: z.string(),
    provider: z.string(),
    clientId: z.string(),
    isOidc: z.boolean(),
    issuerUrl: z.string().nullable(),
    supportedFlows: z.array(z.string()).nullable(),
  })),
});

const oauthInitResponseSchema = z.object({
  success: z.boolean(),
  authorizationUrl: z.string().url(),
});

const oauthCallbackResponseSchema = z.object({
  success: z.boolean(),
  accessToken: z.string(),
  refreshToken: z.string().optional(),
  idToken: z.string().optional(),
  expiresIn: z.number().optional(),
  tokenType: z.string().optional(),
});

const deviceFlowInitResponseSchema = z.object({
  success: z.boolean(),
  deviceCode: z.string(),
  userCode: z.string(),
  verificationUrl: z.string().url(),
  expiresIn: z.number(),
  interval: z.number(),
});

const deviceFlowCheckResponseSchema = z.object({
  success: z.boolean(),
  status: z.enum(['pending', 'complete', 'expired']),
  accessToken: z.string().optional(),
  refreshToken: z.string().optional(),
  idToken: z.string().optional(),
  expiresIn: z.number().optional(),
});

const tokenRevokeResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

const tokenRefreshResponseSchema = z.object({
  success: z.boolean(),
  accessToken: z.string(),
  refreshToken: z.string().optional(),
  idToken: z.string().optional(),
  expiresIn: z.number().optional(),
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Routes
export const ssoRoutes = new OpenAPIHono()
  // Get all SSO providers
  .openapi(
    createRoute({
      method: 'get',
      path: '/providers',
      tags: ['SSO'],
      summary: 'Get all SSO providers',
      description: 'Get all SSO providers for the current tenant',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'SSO providers retrieved successfully',
          content: {
            'application/json': {
              schema: ssoProvidersResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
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
  )
  
  // Create SSO provider
  .openapi(
    createRoute({
      method: 'post',
      path: '/providers',
      tags: ['SSO'],
      summary: 'Create SSO provider',
      description: 'Create a new SSO provider for the current tenant',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: ssoProviderSchema,
            },
          },
        },
      },
      responses: {
        201: {
          description: 'SSO provider created successfully',
          content: {
            'application/json': {
              schema: ssoProviderResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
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
  )
  
  // Get SSO provider by ID
  .openapi(
    createRoute({
      method: 'get',
      path: '/providers/:providerId',
      tags: ['SSO'],
      summary: 'Get SSO provider',
      description: 'Get SSO provider by ID',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'SSO provider retrieved successfully',
          content: {
            'application/json': {
              schema: ssoProviderResponseSchema,
            },
          },
        },
        404: {
          description: 'SSO provider not found',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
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
  )
  
  // Update SSO provider
  .openapi(
    createRoute({
      method: 'put',
      path: '/providers/:providerId',
      tags: ['SSO'],
      summary: 'Update SSO provider',
      description: 'Update SSO provider by ID',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: ssoProviderSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'SSO provider updated successfully',
          content: {
            'application/json': {
              schema: ssoProviderResponseSchema,
            },
          },
        },
        404: {
          description: 'SSO provider not found',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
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
  )
  
  // Delete SSO provider
  .openapi(
    createRoute({
      method: 'delete',
      path: '/providers/:providerId',
      tags: ['SSO'],
      summary: 'Delete SSO provider',
      description: 'Delete SSO provider by ID',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'SSO provider deleted successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        404: {
          description: 'SSO provider not found',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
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
  )
  
  // Initialize OAuth flow
  .openapi(
    createRoute({
      method: 'post',
      path: '/oauth/init',
      tags: ['SSO'],
      summary: 'Initialize OAuth flow',
      description: 'Initialize OAuth authorization flow',
      request: {
        body: {
          content: {
            'application/json': {
              schema: oauthInitSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'OAuth flow initialized successfully',
          content: {
            'application/json': {
              schema: oauthInitResponseSchema,
            },
          },
        },
        404: {
          description: 'SSO provider not found',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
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
  )
  
  // OAuth callback
  .openapi(
    createRoute({
      method: 'post',
      path: '/oauth/callback',
      tags: ['SSO'],
      summary: 'OAuth callback',
      description: 'Handle OAuth callback',
      request: {
        body: {
          content: {
            'application/json': {
              schema: oauthCallbackSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'OAuth callback processed successfully',
          content: {
            'application/json': {
              schema: oauthCallbackResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid callback parameters',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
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
  );
