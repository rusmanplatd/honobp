import type { Context } from 'hono';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { HTTPException } from 'hono/http-exception';
import { TenantFeatureService } from '../services/tenant-feature.service';
import { logger } from '../utils/observability/logger';

const tenantFeatureService = new TenantFeatureService();

// Validation schemas
const featureFlagSchema = z.object({
  enabled: z.boolean(),
  config: z.record(z.any()).optional(),
});

const bulkFeatureFlagsSchema = z.record(
  z.union([
    z.boolean(),
    z.object({
      enabled: z.boolean(),
      config: z.record(z.any()).optional(),
    }),
  ])
);

// Response schemas
const tenantFeatureFlagSchema = z.object({
  id: z.number(),
  tenantId: z.number(),
  featureKey: z.string(),
  enabled: z.boolean(),
  config: z.record(z.any()),
  createdAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime().nullable(),
});

const tenantFeatureFlagsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantFeatureFlagSchema),
});

const tenantFeatureFlagResponseSchema = z.object({
  success: z.boolean(),
  data: tenantFeatureFlagSchema,
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Routes
export const tenantFeatureRoutes = new OpenAPIHono()
  // Get all feature flags for a tenant
  .openapi(
    createRoute({
      method: 'get',
      path: '/{tenantId}/features',
      tags: ['Tenant Features'],
      summary: 'Get all feature flags for a tenant',
      description: 'Returns all feature flags for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          tenantId: z.string().transform((val) => parseInt(val, 10)),
        }),
      },
      responses: {
        200: {
          description: 'Feature flags retrieved successfully',
          content: {
            'application/json': {
              schema: tenantFeatureFlagsResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        403: {
          description: 'Forbidden',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const { tenantId } = c.req.valid('param');
        
        // Check if user has access to this tenant
        const user = c.get('user');
        if (!user.tenantIds.includes(tenantId)) {
          return c.json({
            success: false,
            message: 'You do not have access to this tenant',
          }, 403);
        }
        
        const featureFlags = await tenantFeatureService.getTenantFeatureFlags(tenantId);
        
        return c.json({
          success: true,
          data: featureFlags,
        });
      } catch (error) {
        logger.error('Error getting tenant feature flags', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        throw new HTTPException(500, { message: 'Failed to get feature flags' });
      }
    }
  )
  
  // Check if a feature is enabled
  .openapi(
    createRoute({
      method: 'get',
      path: '/{tenantId}/features/{featureKey}',
      tags: ['Tenant Features'],
      summary: 'Check if a feature is enabled',
      description: 'Checks if a feature is enabled for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          tenantId: z.string().transform((val) => parseInt(val, 10)),
          featureKey: z.string(),
        }),
      },
      responses: {
        200: {
          description: 'Feature status retrieved successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                enabled: z.boolean(),
                config: z.record(z.any()).nullable(),
              }),
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        403: {
          description: 'Forbidden',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const { tenantId, featureKey } = c.req.valid('param');
        
        // Check if user has access to this tenant
        const user = c.get('user');
        if (!user.tenantIds.includes(tenantId)) {
          return c.json({
            success: false,
            message: 'You do not have access to this tenant',
          }, 403);
        }
        
        const enabled = await tenantFeatureService.isFeatureEnabled(tenantId, featureKey);
        const config = await tenantFeatureService.getFeatureConfig(tenantId, featureKey);
        
        return c.json({
          success: true,
          enabled,
          config,
        });
      } catch (error) {
        logger.error('Error checking if feature is enabled', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        throw new HTTPException(500, { message: 'Failed to check feature status' });
      }
    }
  )
  
  // Set feature flag
  .openapi(
    createRoute({
      method: 'put',
      path: '/{tenantId}/features/{featureKey}',
      tags: ['Tenant Features'],
      summary: 'Set feature flag',
      description: 'Sets a feature flag for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          tenantId: z.string().transform((val) => parseInt(val, 10)),
          featureKey: z.string(),
        }),
        body: {
          content: {
            'application/json': {
              schema: featureFlagSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Feature flag set successfully',
          content: {
            'application/json': {
              schema: tenantFeatureFlagResponseSchema,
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
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        403: {
          description: 'Forbidden',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const { tenantId, featureKey } = c.req.valid('param');
        const data = await c.req.json();
        
        // Validate request data
        const validationResult = featureFlagSchema.safeParse(data);
        if (!validationResult.success) {
          return c.json({
            success: false,
            message: 'Invalid input',
            errors: validationResult.error.errors,
          }, 400);
        }
        
        const { enabled, config = {} } = validationResult.data;
        
        // Check if user has access to this tenant
        const user = c.get('user');
        if (!user.tenantIds.includes(tenantId)) {
          return c.json({
            success: false,
            message: 'You do not have access to this tenant',
          }, 403);
        }
        
        // Set feature flag
        const featureFlag = await tenantFeatureService.setFeatureFlag(
          tenantId,
          featureKey,
          enabled,
          config
        );
        
        if (!featureFlag) {
          return c.json({
            success: false,
            message: 'Failed to set feature flag',
          }, 500);
        }
        
        return c.json({
          success: true,
          data: featureFlag,
        });
      } catch (error) {
        logger.error('Error setting feature flag', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        throw new HTTPException(500, { message: 'Failed to set feature flag' });
      }
    }
  )
  
  // Bulk set feature flags
  .openapi(
    createRoute({
      method: 'put',
      path: '/{tenantId}/features',
      tags: ['Tenant Features'],
      summary: 'Bulk set feature flags',
      description: 'Sets multiple feature flags for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          tenantId: z.string().transform((val) => parseInt(val, 10)),
        }),
        body: {
          content: {
            'application/json': {
              schema: bulkFeatureFlagsSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Feature flags set successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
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
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        403: {
          description: 'Forbidden',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const { tenantId } = c.req.valid('param');
        const data = await c.req.json();
        
        // Validate request data
        const validationResult = bulkFeatureFlagsSchema.safeParse(data);
        if (!validationResult.success) {
          return c.json({
            success: false,
            message: 'Invalid input',
            errors: validationResult.error.errors,
          }, 400);
        }
        
        const features = validationResult.data;
        
        // Check if user has access to this tenant
        const user = c.get('user');
        if (!user.tenantIds.includes(tenantId)) {
          return c.json({
            success: false,
            message: 'You do not have access to this tenant',
          }, 403);
        }
        
        // Bulk set feature flags
        const success = await tenantFeatureService.bulkSetFeatureFlags(tenantId, features);
        
        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to set feature flags',
          }, 500);
        }
        
        return c.json({
          success: true,
          message: 'Feature flags set successfully',
        });
      } catch (error) {
        logger.error('Error bulk setting feature flags', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        throw new HTTPException(500, { message: 'Failed to set feature flags' });
      }
    }
  )
  
  // Delete feature flag
  .openapi(
    createRoute({
      method: 'delete',
      path: '/{tenantId}/features/{featureKey}',
      tags: ['Tenant Features'],
      summary: 'Delete feature flag',
      description: 'Deletes a feature flag for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          tenantId: z.string().transform((val) => parseInt(val, 10)),
          featureKey: z.string(),
        }),
      },
      responses: {
        200: {
          description: 'Feature flag deleted successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        403: {
          description: 'Forbidden',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const { tenantId, featureKey } = c.req.valid('param');
        
        // Check if user has access to this tenant
        const user = c.get('user');
        if (!user.tenantIds.includes(tenantId)) {
          return c.json({
            success: false,
            message: 'You do not have access to this tenant',
          }, 403);
        }
        
        // Delete feature flag
        const success = await tenantFeatureService.deleteFeatureFlag(tenantId, featureKey);
        
        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to delete feature flag',
          }, 500);
        }
        
        return c.json({
          success: true,
          message: 'Feature flag deleted successfully',
        });
      } catch (error) {
        logger.error('Error deleting feature flag', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        throw new HTTPException(500, { message: 'Failed to delete feature flag' });
      }
    }
  )
  
  // Copy feature flags from one tenant to another
  .openapi(
    createRoute({
      method: 'post',
      path: '/{tenantId}/features/copy/{sourceTenantId}',
      tags: ['Tenant Features'],
      summary: 'Copy feature flags',
      description: 'Copies feature flags from one tenant to another',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          tenantId: z.string().transform((val) => parseInt(val, 10)),
          sourceTenantId: z.string().transform((val) => parseInt(val, 10)),
        }),
      },
      responses: {
        200: {
          description: 'Feature flags copied successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        403: {
          description: 'Forbidden',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const { tenantId, sourceTenantId } = c.req.valid('param');
        
        // Check if user has access to both tenants
        const user = c.get('user');
        if (!user.tenantIds.includes(tenantId) || !user.tenantIds.includes(sourceTenantId)) {
          return c.json({
            success: false,
            message: 'You do not have access to one or both tenants',
          }, 403);
        }
        
        // Copy feature flags
        const success = await tenantFeatureService.copyFeatureFlags(sourceTenantId, tenantId);
        
        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to copy feature flags',
          }, 500);
        }
        
        return c.json({
          success: true,
          message: 'Feature flags copied successfully',
        });
      } catch (error) {
        logger.error('Error copying feature flags', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        throw new HTTPException(500, { message: 'Failed to copy feature flags' });
      }
    }
  ); 