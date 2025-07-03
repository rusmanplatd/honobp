import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { 
  getAllRoles, 
  getRoleById, 
  createRole,
  updateRole, 
  deleteRole, 
  getAllPermissions, 
  createRoleFromTemplate, 
  getInheritedRoles, 
  getRolesInheritingFrom, 
  addPermissionToRole, 
  removePermissionFromRole, 
  getRoleHierarchy, 
  getRoleHierarchyDiagram, 
  getRolesWithInheritance, 
  bulkAddPermissionsToRole, 
  bulkCreateRoles
} from '../controllers/role.controller';

// Import schemas from schema files
import {
  roleSchema,
  roleResponseSchema,
  rolesResponseSchema,
  createRoleSchema,
  errorResponseSchema
} from '../schemas/role.schema';
import { authenticate } from '../middlewares/auth';
import { z } from 'zod';

// Define common schemas for OpenAPI documentation
// All schemas moved to controller

const router = new OpenAPIHono();

// Apply authentication middleware to all routes
router.use('/*', authenticate);

// Get all roles
router.openapi(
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
router.openapi(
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
router.openapi(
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
router.put('/:id', updateRole);
router.delete('/:id', deleteRole);
router.get('/:id/permissions', getAllPermissions);
router.post('/template', createRoleFromTemplate);
router.get('/:id/inherited-roles', getInheritedRoles);
router.get('/:id/inheriting-roles', getRolesInheritingFrom);
router.post('/:id/permissions/:permissionId', addPermissionToRole);
router.delete('/:id/permissions/:permissionId', removePermissionFromRole);
router.get('/hierarchy', getRoleHierarchy);
router.get('/hierarchy/diagram', getRoleHierarchyDiagram);
router.get('/with-inheritance', getRolesWithInheritance);
router.post('/:id/permissions', bulkAddPermissionsToRole);
router.post('/bulk', bulkCreateRoles);

export default router; 