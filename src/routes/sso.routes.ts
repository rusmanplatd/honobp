import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { 
  getProviders,
  createProvider,
  getProviderById,
  updateProvider,
  deleteProvider,
  initializeOAuthFlow,
  handleOAuthCallback,
  ssoProviderSchema,
  oauthInitSchema,
  oauthCallbackSchema,
  ssoProviderResponseSchema,
  ssoProvidersResponseSchema,
  oauthInitResponseSchema,
  oauthCallbackResponseSchema,
  errorResponseSchema
} from '../controllers/sso.controller';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
import { permissionMiddleware } from '../middlewares/permission';
import { z } from 'zod';

const app = new OpenAPIHono();

// Apply tenant middleware
app.use('/*', tenantMiddleware);

// Apply authentication middleware to most routes except public endpoints
app.use('/providers/*', authMiddleware);
app.use('/providers', authMiddleware);

// Apply permission middleware for provider management
app.use('/providers/*', permissionMiddleware('manage-sso-providers'));
app.use('/providers', permissionMiddleware('manage-sso-providers'));

// Define routes with OpenAPI documentation
const router = new OpenAPIHono()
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
    getProviders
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
    createProvider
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
    getProviderById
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
    updateProvider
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
    deleteProvider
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
    initializeOAuthFlow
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
    handleOAuthCallback
  );

// Mount SSO routes
app.route('/', router);

export default app; 