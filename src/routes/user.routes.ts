import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { 
  getAllUsers, 
  getUserById, 
  createUser,
  bulkCreateUsers,
  updateUser,
  bulkUpdateUsers,
  deleteUser,
  bulkDeleteUsers,
  getCurrentUser,
  assignRolesToUser,
  checkUserPermissions,
  getUsersByRole,
  addUserToTenants,
  removeUserFromTenants,
  setPrimaryTenant,
  getUserTenants,
  getUsersByTenant,
  updateUserTenantSettings
} from '../controllers/user.controller';

// Import schemas from schema files
import {
  createUserSchema,
  updateUserSchema,
  bulkCreateUsersSchema,
  userSchema,
  userResponseSchema,
  usersResponseSchema,
  errorResponseSchema,
  userIdParamSchema,
  bulkUpdateUsersSchema,
  bulkDeleteUsersSchema,
  assignRolesSchema,
  checkPermissionsSchema,
  roleIdParamSchema,
  successResponseSchema,
  permissionCheckResponseSchema,
  addUserToTenantsSchema,
  removeUserFromTenantsSchema,
  setPrimaryTenantSchema,
  getUserTenantsSchema,
  getUsersByTenantSchema,
  updateUserTenantSettingsSchema
} from '../schemas/user.schema';
import { authenticate, hasPermission } from '../middlewares/auth';

const router = new OpenAPIHono();

// Schema definitions moved to controller

// Apply authentication middleware to all routes
router.use('/*', authenticate);

// Apply permission middleware for specific routes
router.use('/bulk-create', hasPermission('users.create'));
router.use('/bulk-update', hasPermission('users.update'));
router.use('/bulk-delete', hasPermission('users.delete'));
router.use('/by-role', hasPermission('users.list'));

// Get all users
router.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Users'],
    summary: 'Get all users',
    description: 'Returns all users',
    responses: {
      200: {
        description: 'Users retrieved successfully',
        content: {
          'application/json': {
            schema: usersResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  getAllUsers
);

// Get user by ID
router.openapi(
  createRoute({
    method: 'get',
    path: '/:id',
    tags: ['Users'],
    summary: 'Get user by ID',
    description: 'Returns a user by ID',
    request: {
      params: userIdParamSchema
    },
    responses: {
      200: {
        description: 'User retrieved successfully',
        content: {
          'application/json': {
            schema: userResponseSchema
          }
        }
      },
      404: {
        description: 'User not found',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  getUserById
);

// Get current user
router.openapi(
  createRoute({
    method: 'get',
    path: '/me',
    tags: ['Users'],
    summary: 'Get current user',
    description: 'Returns the current authenticated user',
    responses: {
      200: {
        description: 'User retrieved successfully',
        content: {
          'application/json': {
            schema: userResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  getCurrentUser
);

// Create user
router.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Users'],
    summary: 'Create user',
    description: 'Creates a new user',
    request: {
      body: {
        content: {
          'application/json': {
            schema: createUserSchema
          }
        }
      }
    },
    responses: {
      201: {
        description: 'User created successfully',
        content: {
          'application/json': {
            schema: userResponseSchema
          }
        }
      },
      400: {
        description: 'Invalid request data',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  createUser
);

// Update user
router.openapi(
  createRoute({
    method: 'put',
    path: '/:id',
    tags: ['Users'],
    summary: 'Update user',
    description: 'Updates an existing user',
    request: {
      params: userIdParamSchema,
      body: {
        content: {
          'application/json': {
            schema: updateUserSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'User updated successfully',
        content: {
          'application/json': {
            schema: userResponseSchema
          }
        }
      },
      404: {
        description: 'User not found',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  updateUser
);

// Delete user
router.openapi(
  createRoute({
    method: 'delete',
    path: '/:id',
    tags: ['Users'],
    summary: 'Delete user',
    description: 'Deletes a user',
    request: {
      params: userIdParamSchema
    },
    responses: {
      200: {
        description: 'User deleted successfully',
        content: {
          'application/json': {
            schema: successResponseSchema
          }
        }
      },
      404: {
        description: 'User not found',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  deleteUser
);

// Bulk create users
router.openapi(
  createRoute({
    method: 'post',
    path: '/bulk-create',
    tags: ['Users'],
    summary: 'Bulk create users',
    description: 'Creates multiple users at once',
    request: {
      body: {
        content: {
          'application/json': {
            schema: bulkCreateUsersSchema
          }
        }
      }
    },
    responses: {
      201: {
        description: 'Users created successfully',
        content: {
          'application/json': {
            schema: usersResponseSchema
          }
        }
      },
      400: {
        description: 'Invalid request data',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  bulkCreateUsers
);

// Bulk update users
router.openapi(
  createRoute({
    method: 'post',
    path: '/bulk-update',
    tags: ['Users'],
    summary: 'Bulk update users',
    description: 'Updates multiple users at once',
    request: {
      body: {
        content: {
          'application/json': {
            schema: bulkUpdateUsersSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'Users updated successfully',
        content: {
          'application/json': {
            schema: usersResponseSchema
          }
        }
      },
      400: {
        description: 'Invalid request data',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  bulkUpdateUsers
);

// Bulk delete users
router.openapi(
  createRoute({
    method: 'post',
    path: '/bulk-delete',
    tags: ['Users'],
    summary: 'Bulk delete users',
    description: 'Deletes multiple users at once',
    request: {
      body: {
        content: {
          'application/json': {
            schema: bulkDeleteUsersSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'Users deleted successfully',
        content: {
          'application/json': {
            schema: successResponseSchema
          }
        }
      },
      400: {
        description: 'Invalid request data',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  bulkDeleteUsers
);

// Assign roles to user
router.openapi(
  createRoute({
    method: 'post',
    path: '/:id/roles',
    tags: ['Users'],
    summary: 'Assign roles to user',
    description: 'Assigns roles to a specific user',
    request: {
      params: userIdParamSchema,
      body: {
        content: {
          'application/json': {
            schema: assignRolesSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'Roles assigned successfully',
        content: {
          'application/json': {
            schema: successResponseSchema
          }
        }
      },
      404: {
        description: 'User not found',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  assignRolesToUser
);

// Check user permissions
router.openapi(
  createRoute({
    method: 'post',
    path: '/check-permissions',
    tags: ['Users'],
    summary: 'Check user permissions',
    description: 'Checks if the current user has specific permissions',
    request: {
      body: {
        content: {
          'application/json': {
            schema: checkPermissionsSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'Permission check completed',
        content: {
          'application/json': {
            schema: permissionCheckResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  checkUserPermissions
);

// Get users by role
router.openapi(
  createRoute({
    method: 'get',
    path: '/by-role/:roleId',
    tags: ['Users'],
    summary: 'Get users by role',
    description: 'Returns all users with a specific role',
    request: {
      params: roleIdParamSchema
    },
    responses: {
      200: {
        description: 'Users retrieved successfully',
        content: {
          'application/json': {
            schema: usersResponseSchema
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
  getUsersByRole
);

// Multi-tenant user routes (without OpenAPI decorators for now due to type issues)

// Add user to multiple tenants
router.post('/:id/tenants', addUserToTenants);

// Remove user from multiple tenants
router.delete('/:id/tenants', removeUserFromTenants);

// Set user's primary tenant
router.put('/:id/primary-tenant', setPrimaryTenant);

// Get user's tenants with detailed information
router.get('/:id/tenants', getUserTenants);

// Get users by tenant with pagination
router.get('/by-tenant/:tenantId', getUsersByTenant);

// Update user tenant settings
router.put('/:id/tenant-settings', updateUserTenantSettings);

export default router; 