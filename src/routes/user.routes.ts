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
  createUserSchema,
  updateUserSchema,
  bulkCreateUsersSchema,
  userSchema,
  userResponseSchema,
  usersResponseSchema,
  errorResponseSchema,
  userIdParamSchema
} from '../controllers/user.controller';
import { authenticate, hasPermission } from '../middlewares/auth';

const router = new OpenAPIHono();

// Additional schemas for the remaining routes
const bulkUpdateUsersSchema = z.object({
  users: z.array(z.object({
    id: z.string(),
    email: z.string().email().optional(),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    isActive: z.boolean().optional(),
    metadata: z.record(z.any()).optional()
  }))
});

const bulkDeleteUsersSchema = z.object({
  userIds: z.array(z.string())
});

const assignRolesSchema = z.object({
  roleIds: z.array(z.string())
});

const checkPermissionsSchema = z.object({
  permissions: z.array(z.string())
});

const roleIdParamSchema = z.object({
  roleId: z.string()
});

const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string()
});

const permissionCheckResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    hasPermissions: z.boolean(),
    permissions: z.record(z.boolean())
  })
});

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

export default router; 