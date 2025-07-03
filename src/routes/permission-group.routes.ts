import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { authenticate } from '../middlewares/auth';
import { 
  getAllPermissionGroups, 
  getPermissionGroupById, 
  createPermissionGroup, 
  updatePermissionGroup, 
  deletePermissionGroup
} from '../controllers/permission-group.controller';
import {
  createPermissionGroupSchema,
  updatePermissionGroupSchema
} from '../schemas/permission-group.schema';
import { permissionMiddleware as hasPermission } from '../middlewares/permission';

const router = new OpenAPIHono();

// Apply auth middleware
router.use('*', authenticate);

// Apply permission middleware
router.use('/*', hasPermission('permissions.view'));

// Get all permission groups
router.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Permission Groups'],
    summary: 'Get all permission groups',
    description: 'Returns a list of all permission groups',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'List of permission groups',
        content: {
          'application/json': {
            schema: z.array(
              z.object({
                id: z.number(),
                name: z.string(),
                description: z.string().nullable(),
                tenantId: z.number().nullable(),
                createdAt: z.string().datetime(),
                updatedAt: z.string().datetime().nullable(),
              })
            ),
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
            }),
          },
        },
      },
    },
  }),
  getAllPermissionGroups
);

// Get permission group by ID
router.openapi(
  createRoute({
    method: 'get',
    path: '/{id}',
    tags: ['Permission Groups'],
    summary: 'Get permission group by ID',
    description: 'Returns a specific permission group by ID',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string().transform((val) => parseInt(val, 10)),
      }),
    },
    responses: {
      200: {
        description: 'Permission group details',
        content: {
          'application/json': {
            schema: z.object({
              id: z.number(),
              name: z.string(),
              description: z.string().nullable(),
              tenantId: z.number().nullable(),
              createdAt: z.string().datetime(),
              updatedAt: z.string().datetime().nullable(),
              permissions: z.array(
                z.object({
                  id: z.number(),
                  name: z.string(),
                  description: z.string().nullable(),
                })
              ),
            }),
          },
        },
      },
      404: {
        description: 'Permission group not found',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
            }),
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
            }),
          },
        },
      },
    },
  }),
  getPermissionGroupById
);

// Create permission group
router.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Permission Groups'],
    summary: 'Create permission group',
    description: 'Creates a new permission group',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: createPermissionGroupSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: 'Permission group created',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
              group: z.object({
                id: z.number(),
                name: z.string(),
                description: z.string().nullable(),
                tenantId: z.number().nullable(),
                createdAt: z.string().datetime(),
                updatedAt: z.string().datetime().nullable(),
                permissions: z.array(
                  z.object({
                    id: z.number(),
                    name: z.string(),
                    description: z.string().nullable(),
                  })
                ),
              }),
            }),
          },
        },
      },
      400: {
        description: 'Invalid input',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
            }),
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
            }),
          },
        },
      },
    },
  }),
  createPermissionGroup
);

// Update permission group
router.openapi(
  createRoute({
    method: 'put',
    path: '/{id}',
    tags: ['Permission Groups'],
    summary: 'Update permission group',
    description: 'Updates an existing permission group',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string().transform((val) => parseInt(val, 10)),
      }),
      body: {
        content: {
          'application/json': {
            schema: updatePermissionGroupSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Permission group updated',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
              group: z.object({
                id: z.number(),
                name: z.string(),
                description: z.string().nullable(),
                tenantId: z.number().nullable(),
                createdAt: z.string().datetime(),
                updatedAt: z.string().datetime().nullable(),
                permissions: z.array(
                  z.object({
                    id: z.number(),
                    name: z.string(),
                    description: z.string().nullable(),
                  })
                ),
              }),
            }),
          },
        },
      },
      400: {
        description: 'Invalid input',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
            }),
          },
        },
      },
      404: {
        description: 'Permission group not found',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
            }),
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
            }),
          },
        },
      },
    },
  }),
  updatePermissionGroup
);

// Delete permission group
router.openapi(
  createRoute({
    method: 'delete',
    path: '/{id}',
    tags: ['Permission Groups'],
    summary: 'Delete permission group',
    description: 'Deletes an existing permission group',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string().transform((val) => parseInt(val, 10)),
      }),
    },
    responses: {
      200: {
        description: 'Permission group deleted',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
            }),
          },
        },
      },
      400: {
        description: 'Invalid input',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
            }),
          },
        },
      },
      404: {
        description: 'Permission group not found',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
            }),
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: z.object({
              message: z.string(),
            }),
          },
        },
      },
    },
  }),
  deletePermissionGroup
);

export default router; 