import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { 
  getAllRoleTemplates,
  getRoleTemplateById,
  createRoleTemplate,
  updateRoleTemplate,
  deleteRoleTemplate
} from '../controllers/tenant-role-template.controller';
import {
  roleTemplateSchema,
  roleTemplatesResponseSchema,
  roleTemplateResponseSchema,
  successResponseSchema
} from '../schemas/tenant-role-template.schema';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';

const router = new OpenAPIHono();

// Apply authentication middleware to all routes
router.use('/*', authMiddleware);

// Apply permission middleware to specific routes
router.use('/', permissionMiddleware('manage-tenant-templates'));

// Get all role templates
router.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Tenant Role Templates'],
    summary: 'Get all role templates',
    description: 'Returns a list of all tenant role templates',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'List of role templates',
        content: {
          'application/json': {
            schema: roleTemplatesResponseSchema,
          },
        },
      },
      401: {
        description: 'Unauthorized',
      },
    },
  }),
  getAllRoleTemplates
);

// Get role template by ID
router.openapi(
  createRoute({
    method: 'get',
    path: '/{id}',
    tags: ['Tenant Role Templates'],
    summary: 'Get role template by ID',
    description: 'Returns a single role template by ID',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string().transform((val) => parseInt(val)),
      }),
    },
    responses: {
      200: {
        description: 'Role template details',
        content: {
          'application/json': {
            schema: roleTemplateResponseSchema,
          },
        },
      },
      404: {
        description: 'Role template not found',
      },
      401: {
        description: 'Unauthorized',
      },
    },
  }),
  getRoleTemplateById
);

// Create new role template
router.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Tenant Role Templates'],
    summary: 'Create new role template',
    description: 'Creates a new role template',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: roleTemplateSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: 'Role template created',
        content: {
          'application/json': {
            schema: roleTemplateResponseSchema,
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
  createRoleTemplate
);

// Update role template
router.openapi(
  createRoute({
    method: 'put',
    path: '/{id}',
    tags: ['Tenant Role Templates'],
    summary: 'Update role template',
    description: 'Updates an existing role template',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string().transform((val) => parseInt(val)),
      }),
      body: {
        content: {
          'application/json': {
            schema: roleTemplateSchema.partial(),
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Role template updated',
        content: {
          'application/json': {
            schema: roleTemplateResponseSchema,
          },
        },
      },
      400: {
        description: 'Invalid input',
      },
      404: {
        description: 'Role template not found',
      },
      401: {
        description: 'Unauthorized',
      },
    },
  }),
  updateRoleTemplate
);

// Delete role template
router.openapi(
  createRoute({
    method: 'delete',
    path: '/{id}',
    tags: ['Tenant Role Templates'],
    summary: 'Delete role template',
    description: 'Deletes an existing role template',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string().transform((val) => parseInt(val)),
      }),
    },
    responses: {
      200: {
        description: 'Role template deleted',
        content: {
          'application/json': {
            schema: successResponseSchema,
          },
        },
      },
      404: {
        description: 'Role template not found',
      },
      401: {
        description: 'Unauthorized',
      },
    },
  }),
  deleteRoleTemplate
);

export default router; 