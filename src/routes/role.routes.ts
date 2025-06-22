import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { getAllRoles, getRoleById, createRole, updateRole, deleteRole, getAllPermissions, createRoleFromTemplate, getInheritedRoles, getRolesInheritingFrom, addPermissionToRole, removePermissionFromRole, getRoleHierarchy, getRoleHierarchyDiagram, getRolesWithInheritance, bulkAddPermissionsToRole, bulkCreateRoles } from '../controllers/role.controller';
import { authenticate } from '../middlewares/auth';
import { z } from 'zod';

// Define common schemas for OpenAPI documentation
const roleSchema = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string().nullable().optional(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
  permissions: z.array(z.string()).optional(),
  inheritsFrom: z.array(z.string()).optional(),
});

const roleResponseSchema = z.object({
  success: z.boolean(),
  data: roleSchema
});

const rolesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(roleSchema)
});

const createRoleSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  inheritsFrom: z.array(z.number()).optional(),
  permissions: z.array(z.number()).optional(),
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string()
});

const app = new OpenAPIHono();

// Apply authentication middleware to all routes
app.use('/*', authenticate);

// Get all roles
app.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Roles'],
    summary: 'Get all roles',
    description: 'Returns all roles',
    responses: {
      200: {
        description: 'Roles retrieved successfully',
        content: {
          'application/json': {
            schema: rolesResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  getAllRoles
);

// Get role by ID
app.openapi(
  createRoute({
    method: 'get',
    path: '/:id',
    tags: ['Roles'],
    summary: 'Get role by ID',
    description: 'Returns a role by ID',
    request: {
      params: z.object({
        id: z.string().transform(val => parseInt(val, 10))
      })
    },
    responses: {
      200: {
        description: 'Role retrieved successfully',
        content: {
          'application/json': {
            schema: roleResponseSchema
          }
        }
      },
      404: {
        description: 'Role not found',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  getRoleById
);

// Create role
app.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Roles'],
    summary: 'Create role',
    description: 'Creates a new role',
    request: {
      body: {
        content: {
          'application/json': {
            schema: createRoleSchema
          }
        }
      }
    },
    responses: {
      201: {
        description: 'Role created successfully',
        content: {
          'application/json': {
            schema: roleResponseSchema
          }
        }
      },
      400: {
        description: 'Invalid input',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  createRole
);

// Use regular routes for the remaining endpoints to avoid type errors
app.put('/:id', updateRole);
app.delete('/:id', deleteRole);
app.get('/:id/permissions', getAllPermissions);
app.post('/template', createRoleFromTemplate);
app.get('/:id/inherited-roles', getInheritedRoles);
app.get('/:id/inheriting-roles', getRolesInheritingFrom);
app.post('/:id/permissions/:permissionId', addPermissionToRole);
app.delete('/:id/permissions/:permissionId', removePermissionFromRole);
app.get('/hierarchy', getRoleHierarchy);
app.get('/hierarchy/diagram', getRoleHierarchyDiagram);
app.get('/with-inheritance', getRolesWithInheritance);
app.post('/:id/permissions', bulkAddPermissionsToRole);
app.post('/bulk', bulkCreateRoles);

export default app; 