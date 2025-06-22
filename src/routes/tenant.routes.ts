import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { authenticate as authMiddleware, hasPermission as permissionMiddleware } from '../middlewares/auth';
import { requireActiveTenantMiddleware, trackTenantUsageMiddleware } from '../middlewares/tenant';
import * as tenantController from '../controllers/tenant.controller';
import { z } from 'zod';

// Define schemas for OpenAPI documentation
const tenantSchema = z.object({
  id: z.number(),
  name: z.string(),
  slug: z.string(),
  plan: z.string().optional(),
  status: z.enum(['active', 'inactive', 'suspended']),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  settings: z.record(z.any()).optional(),
  metadata: z.record(z.any()).optional(),
  parentId: z.number().nullable().optional(),
  inheritSettings: z.boolean().optional(),
  branding: z.object({
    logo: z.string().url().optional(),
    colors: z.object({
      primary: z.string().optional(),
      secondary: z.string().optional(),
    }).optional(),
  }).optional(),
});

const tenantResponseSchema = z.object({
  success: z.boolean(),
  data: tenantSchema
});

const tenantsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantSchema)
});

const tenantTreeResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    tenant: tenantSchema,
    ancestors: z.array(tenantSchema),
    descendants: z.array(tenantSchema)
  })
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string()
});

const app = new OpenAPIHono();

// Create tenant routes instance
const tenantRoutes = new OpenAPIHono();

// Apply authentication middleware to all routes
app.use('/*', authMiddleware);

// Apply permission middleware to specific routes
app.use('/', permissionMiddleware('manage-tenants'));

// Apply active tenant middleware to specific endpoints
app.use('/:id/settings', requireActiveTenantMiddleware);
app.use('/:id/metadata', requireActiveTenantMiddleware);
app.use('/:id/branding', requireActiveTenantMiddleware);

// Apply usage tracking to all tenant routes
app.use('/*', trackTenantUsageMiddleware);

// Get all tenants
app.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Tenants'],
    summary: 'Get all tenants',
    description: 'Returns all tenants the user has access to',
    responses: {
      200: {
        description: 'Tenants retrieved successfully',
        content: {
          'application/json': {
            schema: tenantsResponseSchema
          }
        }
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  tenantController.getAllTenants
);

// Get tenant by ID
app.openapi(
  createRoute({
    method: 'get',
    path: '/:tenantId',
    tags: ['Tenants'],
    summary: 'Get tenant by ID',
    description: 'Returns a tenant by ID',
    request: {
      params: z.object({
        tenantId: z.string().transform(val => parseInt(val, 10))
      })
    },
    responses: {
      200: {
        description: 'Tenant retrieved successfully',
        content: {
          'application/json': {
            schema: tenantResponseSchema
          }
        }
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      404: {
        description: 'Tenant not found',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  tenantController.getTenantById
);

// Add user to tenant
app.use('/:tenantId/users', permissionMiddleware('tenant:manage-users'));
app.post('/:tenantId/users', tenantController.addUserToTenant);

// Remove user from tenant
app.use('/:tenantId/users/:userId', permissionMiddleware('tenant:manage-users'));
app.delete('/:tenantId/users/:userId', tenantController.removeUserFromTenant);

// Set user's primary tenant
app.use('/:tenantId/users/:userId/primary', permissionMiddleware('tenant:manage-users'));
app.put('/:tenantId/users/:userId/primary', tenantController.setUserPrimaryTenant);

// Create new tenant
app.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Tenants'],
    summary: 'Create a new tenant',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: z.object({
              name: z.string().min(3).max(255),
              domain: z.string().min(3).max(255),
              settings: z.string().optional(),
              status: z.enum(['active', 'inactive']).optional(),
              metadata: z.record(z.any()).optional(),
              branding: z.record(z.any()).optional(),
              usageQuota: z.number().optional(),
              parentId: z.number().optional(),
              inheritSettings: z.boolean().optional(),
            }),
          },
        },
      },
    },
    responses: {
      201: {
        description: 'Tenant created successfully',
        content: {
          'application/json': {
            schema: tenantResponseSchema,
          },
        },
      },
      400: {
        description: 'Validation error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  async (c) => {
    return tenantController.createTenant(c);
  }
);

// Update tenant
app.openapi(
  createRoute({
    method: 'put',
    path: '/:tenantId',
    tags: ['Tenants'],
    summary: 'Update a tenant',
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        schema: {
          type: 'integer',
        },
      },
    ],
    request: {
      body: {
        content: {
          'application/json': {
            schema: z.object({
              name: z.string().min(3).max(255).optional(),
              domain: z.string().min(3).max(255).optional(),
              settings: z.string().optional(),
              status: z.enum(['active', 'inactive']).optional(),
              metadata: z.record(z.any()).optional(),
              branding: z.record(z.any()).optional(),
              usageQuota: z.number().optional(),
              parentId: z.number().optional(),
              inheritSettings: z.boolean().optional(),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Tenant updated successfully',
        content: {
          'application/json': {
            schema: tenantResponseSchema,
          },
        },
      },
      400: {
        description: 'Validation error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      404: {
        description: 'Tenant not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  async (c) => {
    return tenantController.updateTenant(c);
  }
);

// Delete tenant
app.openapi(
  createRoute({
    method: 'delete',
    path: '/:tenantId',
    tags: ['Tenants'],
    summary: 'Delete a tenant',
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        schema: {
          type: 'integer',
        },
      },
    ],
    responses: {
      200: {
        description: 'Tenant deleted successfully',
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
        description: 'Tenant not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  async (c) => {
    return tenantController.deleteTenant(c);
  }
);

// Get tenant children
app.openapi(
  createRoute({
    method: 'get',
    path: '/:tenantId/children',
    tags: ['Tenants'],
    summary: 'Get tenant children',
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        schema: {
          type: 'integer',
        },
      },
    ],
    responses: {
      200: {
        description: 'List of child tenants',
        content: {
          'application/json': {
            schema: tenantsResponseSchema,
          },
        },
      },
      404: {
        description: 'Tenant not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  async (c) => {
    return tenantController.getTenantChildren(c);
  }
);

// Get tenant ancestors
app.openapi(
  createRoute({
    method: 'get',
    path: '/:tenantId/ancestors',
    tags: ['Tenants'],
    summary: 'Get tenant ancestors',
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        schema: {
          type: 'integer',
        },
      },
    ],
    responses: {
      200: {
        description: 'List of ancestor tenants',
        content: {
          'application/json': {
            schema: tenantsResponseSchema,
          },
        },
      },
      404: {
        description: 'Tenant not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  async (c) => {
    return tenantController.getTenantAncestors(c);
  }
);

// Get tenant tree
app.openapi(
  createRoute({
    method: 'get',
    path: '/:tenantId/tree',
    tags: ['Tenants'],
    summary: 'Get tenant hierarchy tree',
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: 'tenantId',
        in: 'path',
        required: true,
        schema: {
          type: 'integer',
        },
      },
    ],
    responses: {
      200: {
        description: 'Tenant hierarchy tree',
        content: {
          'application/json': {
            schema: tenantTreeResponseSchema,
          },
        },
      },
      404: {
        description: 'Tenant not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  async (c) => {
    return tenantController.getTenantTree(c);
  }
);

// Get root tenants
app.openapi(
  createRoute({
    method: 'get',
    path: '/roots',
    tags: ['Tenants'],
    summary: 'Get root tenants (tenants without parents)',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'List of root tenants',
        content: {
          'application/json': {
            schema: tenantsResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  async (c) => {
    return tenantController.getRootTenants(c);
  }
);

// Mount tenant routes
app.route('/tenants', tenantRoutes);

export default app; 