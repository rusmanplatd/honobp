import type { Context } from 'hono';
import { TenantService } from '../services/tenant.service';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { UserService } from '../services/user.service';
import { logger } from '../utils/observability/logger';

const tenantService = new TenantService();
const userService = new UserService();

// Validation schemas
const createTenantSchema = z.object({
  name: z.string().min(3).max(255),
  domain: z.string().min(3).max(255),
  settings: z.string().optional(),
  status: z.enum(['active', 'inactive']).optional(),
  metadata: z.record(z.any()).optional(),
  branding: z.record(z.any()).optional(),
  usageQuota: z.number().optional(),
});

const updateTenantSchema = z.object({
  name: z.string().min(3).max(255).optional(),
  domain: z.string().min(3).max(255).optional(),
  settings: z.string().optional(),
  status: z.enum(['active', 'inactive']).optional(),
  metadata: z.record(z.any()).optional(),
  branding: z.record(z.any()).optional(),
  usageQuota: z.number().optional(),
});

// OpenAPI schemas
const tenantSchema = z.object({
  id: z.number(),
  name: z.string(),
  domain: z.string(),
  settings: z.string(),
  status: z.string(),
  metadata: z.record(z.any()),
  branding: z.record(z.any()),
  usageQuota: z.number().nullable(),
  usageCount: z.number(),
  lastActivityAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const tenantResponseSchema = z.object({
  success: z.boolean(),
  data: tenantSchema,
});

const tenantsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantSchema),
});

const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Routes
export const tenantRoutes = new OpenAPIHono()
  // Get all tenants
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Tenants'],
      summary: 'Get all tenants',
      description: 'Returns a list of all tenants',
      security: [{ bearerAuth: [] }],
      request: {
        query: z.object({
          includeInactive: z.enum(['true', 'false']).optional(),
        }),
      },
      responses: {
        200: {
          description: 'List of tenants',
          content: {
            'application/json': {
              schema: tenantsResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const query = c.req.query();
      const includeInactive = query.includeInactive === 'true';
      
      const tenants = await tenantService.getAllTenants(includeInactive);
      return c.json({ success: true, data: tenants });
    }
  )
  
  // Get tenant by ID
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}',
      tags: ['Tenants'],
      summary: 'Get tenant by ID',
      description: 'Returns a single tenant by ID',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Tenant details',
          content: {
            'application/json': {
              schema: tenantResponseSchema,
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      const tenant = await tenantService.getTenantById(id);
      
      if (!tenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: tenant });
    }
  )
  
  // Create new tenant
  .openapi(
    createRoute({
      method: 'post',
      path: '/',
      tags: ['Tenants'],
      summary: 'Create new tenant',
      description: 'Creates a new tenant',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: createTenantSchema,
            },
          },
        },
      },
      responses: {
        201: {
          description: 'Tenant created',
          content: {
            'application/json': {
              schema: tenantResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const data = await c.req.json();
      const validationResult = createTenantSchema.safeParse(data);
      
      if (!validationResult.success) {
        return c.json({ success: false, errors: validationResult.error.errors }, 400);
      }
      
      // Check if domain already exists
      const existingTenant = await tenantService.getTenantByDomain(validationResult.data.domain);
      if (existingTenant) {
        return c.json({ success: false, message: 'Domain already in use' }, 400);
      }
      
      const tenant = await tenantService.createTenant(validationResult.data);
      return c.json({ success: true, data: tenant }, 201);
    }
  )
  
  // Update tenant
  .openapi(
    createRoute({
      method: 'put',
      path: '/{id}',
      tags: ['Tenants'],
      summary: 'Update tenant',
      description: 'Updates an existing tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
        body: {
          content: {
            'application/json': {
              schema: updateTenantSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Tenant updated',
          content: {
            'application/json': {
              schema: tenantResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      const data = await c.req.json();
      const validationResult = updateTenantSchema.safeParse(data);
      
      if (!validationResult.success) {
        return c.json({ success: false, errors: validationResult.error.errors }, 400);
      }
      
      const existingTenant = await tenantService.getTenantById(id);
      if (!existingTenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      // Check if domain is being updated and already exists
      if (validationResult.data.domain && validationResult.data.domain !== existingTenant.domain) {
        const domainExists = await tenantService.getTenantByDomain(validationResult.data.domain);
        if (domainExists) {
          return c.json({ success: false, message: 'Domain already in use' }, 400);
        }
      }
      
      const tenant = await tenantService.updateTenant(id, validationResult.data);
      return c.json({ success: true, data: tenant });
    }
  )
  
  // Delete tenant
  .openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      tags: ['Tenants'],
      summary: 'Delete tenant',
      description: 'Deletes an existing tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Tenant deleted',
          content: {
            'application/json': {
              schema: successResponseSchema,
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      
      const existingTenant = await tenantService.getTenantById(id);
      if (!existingTenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      await tenantService.deleteTenant(id);
      return c.json({ success: true, message: 'Tenant deleted successfully' });
    }
  )
  
  // Get tenant settings
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}/settings',
      tags: ['Tenants'],
      summary: 'Get tenant settings',
      description: 'Returns settings for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Tenant settings',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.record(z.any()),
              }),
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      
      const settings = await tenantService.getTenantSettings(id);
      if (settings === null) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: settings });
    }
  )
  
  // Update tenant settings
  .openapi(
    createRoute({
      method: 'put',
      path: '/{id}/settings',
      tags: ['Tenants'],
      summary: 'Update tenant settings',
      description: 'Updates settings for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
        body: {
          content: {
            'application/json': {
              schema: z.record(z.any()),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Tenant settings updated',
          content: {
            'application/json': {
              schema: tenantResponseSchema,
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      const settings = await c.req.json();
      
      const tenant = await tenantService.updateTenantSettings(id, settings);
      if (!tenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: tenant });
    }
  )
  
  // Get tenant metadata
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}/metadata',
      tags: ['Tenants'],
      summary: 'Get tenant metadata',
      description: 'Returns metadata for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Tenant metadata',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.record(z.any()),
              }),
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      
      const metadata = await tenantService.getTenantMetadata(id);
      if (metadata === null) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: metadata });
    }
  )
  
  // Update tenant metadata
  .openapi(
    createRoute({
      method: 'put',
      path: '/{id}/metadata',
      tags: ['Tenants'],
      summary: 'Update tenant metadata',
      description: 'Updates metadata for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
        body: {
          content: {
            'application/json': {
              schema: z.record(z.any()),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Tenant metadata updated',
          content: {
            'application/json': {
              schema: tenantResponseSchema,
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      const metadata = await c.req.json();
      
      const tenant = await tenantService.updateTenantMetadata(id, metadata);
      if (!tenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: tenant });
    }
  )
  
  // Activate tenant
  .openapi(
    createRoute({
      method: 'post',
      path: '/{id}/activate',
      tags: ['Tenants'],
      summary: 'Activate tenant',
      description: 'Activates a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Tenant activated',
          content: {
            'application/json': {
              schema: tenantResponseSchema,
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      
      const tenant = await tenantService.activateTenant(id);
      if (!tenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: tenant });
    }
  )
  
  // Deactivate tenant
  .openapi(
    createRoute({
      method: 'post',
      path: '/{id}/deactivate',
      tags: ['Tenants'],
      summary: 'Deactivate tenant',
      description: 'Deactivates a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Tenant deactivated',
          content: {
            'application/json': {
              schema: tenantResponseSchema,
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      
      const tenant = await tenantService.deactivateTenant(id);
      if (!tenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: tenant });
    }
  )
  
  // Get tenant branding
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}/branding',
      tags: ['Tenants'],
      summary: 'Get tenant branding',
      description: 'Returns branding for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Tenant branding',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.record(z.any()),
              }),
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      
      const branding = await tenantService.getTenantBranding(id);
      if (branding === null) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: branding });
    }
  )
  
  // Update tenant branding
  .openapi(
    createRoute({
      method: 'put',
      path: '/{id}/branding',
      tags: ['Tenants'],
      summary: 'Update tenant branding',
      description: 'Updates branding for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
        body: {
          content: {
            'application/json': {
              schema: z.record(z.any()),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Tenant branding updated',
          content: {
            'application/json': {
              schema: tenantResponseSchema,
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      const branding = await c.req.json();
      
      const tenant = await tenantService.updateTenantBranding(id, branding);
      if (!tenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: tenant });
    }
  )
  
  // Get tenant usage
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}/usage',
      tags: ['Tenants'],
      summary: 'Get tenant usage',
      description: 'Returns usage statistics for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Tenant usage',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.object({
                  usageCount: z.number(),
                  usageQuota: z.number().nullable(),
                  lastActivityAt: z.string().datetime(),
                }),
              }),
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      
      const usage = await tenantService.getTenantUsage(id);
      if (usage === null) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: usage });
    }
  )
  
  // Update tenant usage quota
  .openapi(
    createRoute({
      method: 'put',
      path: '/{id}/usage/quota',
      tags: ['Tenants'],
      summary: 'Update tenant usage quota',
      description: 'Updates usage quota for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
        body: {
          content: {
            'application/json': {
              schema: z.object({
                quota: z.number().nullable(),
              }),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Tenant usage quota updated',
          content: {
            'application/json': {
              schema: tenantResponseSchema,
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      const { quota } = await c.req.json();
      
      const tenant = await tenantService.updateTenantUsageQuota(id, quota);
      if (!tenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: tenant });
    }
  )
  
  // Reset tenant usage
  .openapi(
    createRoute({
      method: 'post',
      path: '/{id}/usage/reset',
      tags: ['Tenants'],
      summary: 'Reset tenant usage',
      description: 'Resets usage count for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Tenant usage reset',
          content: {
            'application/json': {
              schema: tenantResponseSchema,
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      
      const tenant = await tenantService.resetTenantUsage(id);
      if (!tenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: tenant });
    }
  )
  
  // Get tenant feature flags
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}/features',
      tags: ['Tenants'],
      summary: 'Get tenant feature flags',
      description: 'Returns feature flags for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Tenant feature flags',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.record(z.boolean()),
              }),
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      
      const features = await tenantService.getTenantFeatureFlags(id);
      if (features === null) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: features });
    }
  )
  
  // Update tenant feature flags
  .openapi(
    createRoute({
      method: 'put',
      path: '/{id}/features',
      tags: ['Tenants'],
      summary: 'Update tenant feature flags',
      description: 'Updates feature flags for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
        body: {
          content: {
            'application/json': {
              schema: z.record(z.boolean()),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Tenant feature flags updated',
          content: {
            'application/json': {
              schema: tenantResponseSchema,
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      const features = await c.req.json();
      
      const tenant = await tenantService.updateTenantFeatureFlags(id, features);
      if (!tenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: tenant });
    }
  )
  
  // Get tenant rate limits
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}/rate-limits',
      tags: ['Tenants'],
      summary: 'Get tenant rate limits',
      description: 'Returns rate limit settings for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Tenant rate limits',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.object({
                  enabled: z.boolean(),
                  requestsPerMinute: z.number(),
                  requestsPerHour: z.number(),
                  requestsPerDay: z.number(),
                  overrideGlobalLimits: z.boolean(),
                  pathSpecificLimits: z.record(z.object({
                    requestsPerMinute: z.number().optional(),
                    requestsPerHour: z.number().optional(),
                    requestsPerDay: z.number().optional(),
                  })),
                }),
              }),
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      
      const rateLimits = await tenantService.getTenantRateLimits(id);
      if (rateLimits === null) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: rateLimits });
    }
  )
  
  // Update tenant rate limits
  .openapi(
    createRoute({
      method: 'put',
      path: '/{id}/rate-limits',
      tags: ['Tenants'],
      summary: 'Update tenant rate limits',
      description: 'Updates rate limit settings for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
        body: {
          content: {
            'application/json': {
              schema: z.object({
                enabled: z.boolean().optional(),
                requestsPerMinute: z.number().optional(),
                requestsPerHour: z.number().optional(),
                requestsPerDay: z.number().optional(),
                overrideGlobalLimits: z.boolean().optional(),
                pathSpecificLimits: z.record(z.object({
                  requestsPerMinute: z.number().optional(),
                  requestsPerHour: z.number().optional(),
                  requestsPerDay: z.number().optional(),
                })).optional(),
              }),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Tenant rate limits updated',
          content: {
            'application/json': {
              schema: tenantResponseSchema,
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      const rateLimits = await c.req.json();
      
      const tenant = await tenantService.updateTenantRateLimits(id, rateLimits);
      if (!tenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: tenant });
    }
  )
  
  // Get tenant analytics
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}/analytics',
      tags: ['Tenants'],
      summary: 'Get tenant analytics',
      description: 'Returns analytics data for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
        query: z.object({
          period: z.enum(['day', 'week', 'month', 'year']).optional(),
          startDate: z.string().optional(),
          endDate: z.string().optional(),
        }),
      },
      responses: {
        200: {
          description: 'Tenant analytics',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.object({
                  totalRequests: z.number(),
                  averageResponseTime: z.number(),
                  errorRate: z.number(),
                  activeUsers: z.number(),
                  requestsByPath: z.record(z.number()),
                  requestsByMethod: z.record(z.number()),
                  requestsByDay: z.record(z.number()),
                  topUsers: z.array(z.object({
                    userId: z.number(),
                    name: z.string(),
                    email: z.string(),
                    requestCount: z.number(),
                  })),
                }),
              }),
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      const query = c.req.query();
      const period = query.period || 'week';
      const startDate = query.startDate ? new Date(query.startDate) : undefined;
      const endDate = query.endDate ? new Date(query.endDate) : undefined;
      
      const analytics = await tenantService.getTenantAnalytics(id, { period, startDate, endDate });
      if (analytics === null) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: analytics });
    }
  )
  
  // Start tenant onboarding
  .openapi(
    createRoute({
      method: 'post',
      path: '/{id}/onboarding/start',
      tags: ['Tenants'],
      summary: 'Start tenant onboarding',
      description: 'Initiates the onboarding process for a tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
        body: {
          content: {
            'application/json': {
              schema: z.object({
                steps: z.array(z.string()).optional(),
                welcomeEmail: z.boolean().optional(),
                setupAdmin: z.boolean().optional(),
              }),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Tenant onboarding started',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.object({
                  onboardingId: z.string(),
                  steps: z.array(z.object({
                    id: z.string(),
                    name: z.string(),
                    status: z.enum(['pending', 'in_progress', 'completed', 'skipped']),
                  })),
                  startedAt: z.string().datetime(),
                }),
              }),
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      const options = await c.req.json();
      
      const onboarding = await tenantService.startTenantOnboarding(id, options);
      if (onboarding === null) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      return c.json({ success: true, data: onboarding });
    }
  )
  
  // Get tenant onboarding status
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}/onboarding/status',
      tags: ['Tenants'],
      summary: 'Get tenant onboarding status',
      description: 'Returns the current status of tenant onboarding',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Tenant onboarding status',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.object({
                  onboardingId: z.string(),
                  status: z.enum(['not_started', 'in_progress', 'completed']),
                  progress: z.number(),
                  steps: z.array(z.object({
                    id: z.string(),
                    name: z.string(),
                    status: z.enum(['pending', 'in_progress', 'completed', 'skipped']),
                    completedAt: z.string().datetime().nullable(),
                  })),
                  startedAt: z.string().datetime(),
                  completedAt: z.string().datetime().nullable(),
                }),
              }),
            },
          },
        },
        404: {
          description: 'Tenant not found or onboarding not started',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      
      const status = await tenantService.getTenantOnboardingStatus(id);
      if (status === null) {
        return c.json({ success: false, message: 'Tenant not found or onboarding not started' }, 404);
      }
      
      return c.json({ success: true, data: status });
    }
  )
  
  // Complete tenant onboarding step
  .openapi(
    createRoute({
      method: 'post',
      path: '/{id}/onboarding/steps/{stepId}/complete',
      tags: ['Tenants'],
      summary: 'Complete tenant onboarding step',
      description: 'Marks an onboarding step as completed',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
          stepId: z.string(),
        }),
        body: {
          content: {
            'application/json': {
              schema: z.object({
                data: z.record(z.any()).optional(),
              }),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Onboarding step completed',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.object({
                  stepId: z.string(),
                  status: z.enum(['completed']),
                  completedAt: z.string().datetime(),
                }),
              }),
            },
          },
        },
        404: {
          description: 'Tenant or step not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id, stepId } = c.req.valid('param');
      const { data } = await c.req.json();
      
      const result = await tenantService.completeTenantOnboardingStep(id, stepId, data);
      if (result === null) {
        return c.json({ success: false, message: 'Tenant or step not found' }, 404);
      }
      
      return c.json({ success: true, data: result });
    }
  )
  
  // Add user to tenant
  .openapi(
    {
      tags: ['Tenants'],
      summary: 'Add user to tenant',
      description: 'Add an existing user to a tenant',
      parameters: [
        {
          name: 'tenantId',
          in: 'path',
          required: true,
          schema: { type: 'number' }
        }
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['userId'],
              properties: {
                userId: { type: 'number' },
                isPrimary: { type: 'boolean' }
              }
            }
          }
        }
      },
      responses: {
        '200': {
          description: 'User added to tenant',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' }
                }
              }
            }
          }
        },
        '400': {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  message: { type: 'string' }
                }
              }
            }
          }
        },
        '404': {
          description: 'Tenant or user not found',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  message: { type: 'string' }
                }
              }
            }
          }
        }
      }
    },
    async (c) => {
      try {
        const tenantId = parseInt(c.req.param('tenantId'));
        const { userId, isPrimary = false } = await c.req.json();
        
        // Check if tenant exists
        const tenant = await tenantService.getTenantById(tenantId);
        if (!tenant) {
          return c.json({ success: false, message: 'Tenant not found' }, 404);
        }
        
        // Check if user exists
        const user = await userService.getUserById(userId);
        if (!user) {
          return c.json({ success: false, message: 'User not found' }, 404);
        }
        
        // Add user to tenant
        const result = await userService.addUserToTenant(userId, tenantId, isPrimary);
        
        if (!result) {
          return c.json({ success: false, message: 'Failed to add user to tenant' }, 500);
        }
        
        return c.json({ success: true });
      } catch (error) {
        logger.error('Error adding user to tenant', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          tenantId: c.req.param('tenantId')
        });
        
        return c.json({ success: false, message: 'Failed to add user to tenant' }, 500);
      }
    }
  )
  
  // Remove user from tenant
  .openapi(
    {
      tags: ['Tenants'],
      summary: 'Remove user from tenant',
      description: 'Remove a user from a tenant',
      parameters: [
        {
          name: 'tenantId',
          in: 'path',
          required: true,
          schema: { type: 'number' }
        },
        {
          name: 'userId',
          in: 'path',
          required: true,
          schema: { type: 'number' }
        }
      ],
      responses: {
        '200': {
          description: 'User removed from tenant',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' }
                }
              }
            }
          }
        },
        '404': {
          description: 'Tenant or user not found',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  message: { type: 'string' }
                }
              }
            }
          }
        }
      }
    },
    async (c) => {
      try {
        const tenantId = parseInt(c.req.param('tenantId'));
        const userId = parseInt(c.req.param('userId'));
        
        // Check if tenant exists
        const tenant = await tenantService.getTenantById(tenantId);
        if (!tenant) {
          return c.json({ success: false, message: 'Tenant not found' }, 404);
        }
        
        // Check if user exists
        const user = await userService.getUserById(userId);
        if (!user) {
          return c.json({ success: false, message: 'User not found' }, 404);
        }
        
        // Remove user from tenant
        const result = await userService.removeUserFromTenant(userId, tenantId);
        
        if (!result) {
          return c.json({ success: false, message: 'Failed to remove user from tenant' }, 500);
        }
        
        return c.json({ success: true });
      } catch (error) {
        logger.error('Error removing user from tenant', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          tenantId: c.req.param('tenantId'),
          userId: c.req.param('userId')
        });
        
        return c.json({ success: false, message: 'Failed to remove user from tenant' }, 500);
      }
    }
  )
  
  // Set user's primary tenant
  .openapi(
    {
      tags: ['Tenants'],
      summary: 'Set primary tenant for user',
      description: 'Set a tenant as the primary tenant for a user',
      parameters: [
        {
          name: 'tenantId',
          in: 'path',
          required: true,
          schema: { type: 'number' }
        },
        {
          name: 'userId',
          in: 'path',
          required: true,
          schema: { type: 'number' }
        }
      ],
      responses: {
        '200': {
          description: 'Primary tenant set',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' }
                }
              }
            }
          }
        },
        '404': {
          description: 'Tenant or user not found',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  message: { type: 'string' }
                }
              }
            }
          }
        }
      }
    },
    async (c) => {
      try {
        const tenantId = parseInt(c.req.param('tenantId'));
        const userId = parseInt(c.req.param('userId'));
        
        // Check if tenant exists
        const tenant = await tenantService.getTenantById(tenantId);
        if (!tenant) {
          return c.json({ success: false, message: 'Tenant not found' }, 404);
        }
        
        // Check if user exists
        const user = await userService.getUserById(userId);
        if (!user) {
          return c.json({ success: false, message: 'User not found' }, 404);
        }
        
        // Set primary tenant
        const result = await userService.setUserPrimaryTenant(userId, tenantId);
        
        if (!result) {
          return c.json({ success: false, message: 'Failed to set primary tenant' }, 500);
        }
        
        return c.json({ success: true });
      } catch (error) {
        logger.error('Error setting primary tenant', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          tenantId: c.req.param('tenantId'),
          userId: c.req.param('userId')
        });
        
        return c.json({ success: false, message: 'Failed to set primary tenant' }, 500);
      }
    }
  ); 