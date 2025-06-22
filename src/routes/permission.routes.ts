import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { getAllPermissions, getPermissionById, createPermission, updatePermission, deletePermission } from '../controllers/permission.controller';';
import { authenticate, hasPermission } from '../middlewares/auth';
import { z } from 'zod';

const router = new OpenAPIHono();

// Apply authentication middleware to all routes
router.use('/*', authenticate);

// Define schemas
const permissionSchema = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string().nullable().optional(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
});

const createPermissionSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().optional(),
});

const updatePermissionSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().optional().nullable(),
});

const errorResponseSchema = z.object({
  message: z.string()
});

// Get all permissions
router.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Permissions'],
    security: [{ bearerAuth: [] }],
    summary: 'Get all permissions',
    description: 'Returns a list of all permissions',
    responses: {
      200: {
        description: 'List of permissions',
        content: {
          'application/json': {
            schema: z.array(permissionSchema),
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
  hasPermission('permissions.view'),
  permissionController.getAllPermissions
);

// Get permission by ID
router.openapi(
  createRoute({
    method: 'get',
    path: '/:id',
    tags: ['Permissions'],
    security: [{ bearerAuth: [] }],
    summary: 'Get permission by ID',
    description: 'Returns a permission by its ID',
    request: {
      params: z.object({
        id: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'Permission details',
        content: {
          'application/json': {
            schema: permissionSchema,
          },
        },
      },
      400: {
        description: 'Invalid permission ID',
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
      404: {
        description: 'Permission not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  hasPermission('permissions.view'),
  permissionController.getPermissionById
);

// Create permission
router.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Permissions'],
    security: [{ bearerAuth: [] }],
    summary: 'Create a new permission',
    description: 'Creates a new permission',
    request: {
      body: {
        content: {
          'application/json': {
            schema: createPermissionSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: 'Permission created successfully',
        content: {
          'application/json': {
            schema: permissionSchema,
          },
        },
      },
      400: {
        description: 'Invalid input or permission name already exists',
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
  hasPermission('permissions.create'),
  permissionController.createPermission
);

// Update permission
router.openapi(
  createRoute({
    method: 'put',
    path: '/:id',
    tags: ['Permissions'],
    security: [{ bearerAuth: [] }],
    summary: 'Update a permission',
    description: 'Updates an existing permission',
    request: {
      params: z.object({
        id: z.string(),
      }),
      body: {
        content: {
          'application/json': {
            schema: updatePermissionSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Permission updated successfully',
        content: {
          'application/json': {
            schema: permissionSchema,
          },
        },
      },
      400: {
        description: 'Invalid input or permission name already exists',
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
      404: {
        description: 'Permission not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  hasPermission('permissions.update'),
  permissionController.updatePermission
);

// Delete permission
router.openapi(
  createRoute({
    method: 'delete',
    path: '/:id',
    tags: ['Permissions'],
    security: [{ bearerAuth: [] }],
    summary: 'Delete a permission',
    description: 'Deletes a permission by its ID',
    request: {
      params: z.object({
        id: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'Permission deleted successfully',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
              success: z.boolean(),
            }),
          },
        },
      },
      400: {
        description: 'Invalid permission ID',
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
      404: {
        description: 'Permission not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  hasPermission('permissions.delete'),
  permissionController.deletePermission
);

export default router; 