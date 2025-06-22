import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import * as userController from '../controllers/user.controller';
import { authenticate, hasPermission } from '../middlewares/auth';
import { z } from 'zod';

const userRoutes = new OpenAPIHono();

// Apply authentication middleware to all routes
userRoutes.use('/*', authenticate);

// Define schemas
const userSchema = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string().email(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
  roles: z.array(z.string()).optional(),
  tenantId: z.number().optional(),
  externalId: z.string().optional(),
  externalProvider: z.string().optional(),
});

const userResponseSchema = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string().email(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
  roles: z.array(z.string()).optional(),
  tenantId: z.number().optional(),
  externalId: z.string().optional(),
  externalProvider: z.string().optional(),
});

const userListResponseSchema = z.object({
  users: z.array(userResponseSchema),
  total: z.number(),
  page: z.number(),
  limit: z.number(),
  totalPages: z.number(),
});

const createUserSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(100),
  roles: z.array(z.string()).optional(),
  tenantId: z.number().optional(),
  externalId: z.string().optional(),
  externalProvider: z.string().optional(),
});

const updateUserSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  email: z.string().email().optional(),
  password: z.string().min(8).max(100).optional(),
  roles: z.array(z.string()).optional(),
  tenantId: z.number().optional(),
  externalId: z.string().optional(),
  externalProvider: z.string().optional(),
});

const bulkCreateUsersSchema = z.object({
  users: z.array(z.object({
    name: z.string().min(2).max(100),
    email: z.string().email(),
    password: z.string().min(8).max(100).optional(),
    roles: z.array(z.string()).optional(),
    tenantId: z.number().optional(),
    externalId: z.string().optional(),
    externalProvider: z.string().optional(),
  }))
});

const bulkUpdateUsersSchema = z.object({
  users: z.array(z.object({
    id: z.number(),
    data: z.object({
      name: z.string().min(2).max(100).optional(),
      email: z.string().email().optional(),
      password: z.string().min(8).max(100).optional(),
      roles: z.array(z.string()).optional(),
      tenantId: z.number().optional(),
      externalId: z.string().optional(),
      externalProvider: z.string().optional(),
    })
  }))
});

const bulkDeleteUsersSchema = z.object({
  userIds: z.array(z.number())
});

const errorResponseSchema = z.object({
  error: z.string()
});

// Get current user
userRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/me',
    tags: ['Users'],
    security: [{ bearerAuth: [] }],
    summary: 'Get current user',
    description: 'Returns the currently authenticated user',
    responses: {
      200: {
        description: 'Current user details',
        content: {
          'application/json': {
            schema: userResponseSchema,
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
    },
  }),
  userController.getCurrentUser
);

// Get users by role
userRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/by-role',
    tags: ['Users'],
    security: [{ bearerAuth: [] }],
    summary: 'Get users by role',
    description: 'Returns users that have the specified role',
    request: {
      query: z.object({
        role: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'List of users with the specified role',
        content: {
          'application/json': {
            schema: z.array(userResponseSchema),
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
  hasPermission('users.list'),
  userController.getUsersByRole
);

// Bulk create users
userRoutes.openapi(
  createRoute({
    method: 'post',
    path: '/bulk-create',
    tags: ['Users'],
    security: [{ bearerAuth: [] }],
    summary: 'Create multiple users in bulk',
    description: 'Creates multiple users in a single request',
    request: {
      body: {
        content: {
          'application/json': {
            schema: bulkCreateUsersSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: 'Users created successfully with results',
        content: {
          'application/json': {
            schema: z.object({
              success: z.array(userResponseSchema),
              failed: z.array(z.object({
                email: z.string(),
                error: z.string(),
              })),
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
  hasPermission('users.create'),
  userController.bulkCreateUsers
);

// Bulk update users
userRoutes.openapi(
  createRoute({
    method: 'put',
    path: '/bulk-update',
    tags: ['Users'],
    security: [{ bearerAuth: [] }],
    summary: 'Update multiple users in bulk',
    description: 'Updates multiple users in a single request',
    request: {
      body: {
        content: {
          'application/json': {
            schema: bulkUpdateUsersSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Users updated successfully with results',
        content: {
          'application/json': {
            schema: z.object({
              success: z.array(userResponseSchema),
              failed: z.array(z.object({
                id: z.number(),
                error: z.string(),
              })),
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
  hasPermission('users.update'),
  userController.bulkUpdateUsers
);

// Bulk delete users
userRoutes.openapi(
  createRoute({
    method: 'delete',
    path: '/bulk-delete',
    tags: ['Users'],
    security: [{ bearerAuth: [] }],
    summary: 'Delete multiple users in bulk',
    description: 'Deletes multiple users in a single request',
    request: {
      body: {
        content: {
          'application/json': {
            schema: bulkDeleteUsersSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Users deleted successfully with results',
        content: {
          'application/json': {
            schema: z.object({
              success: z.array(z.number()),
              failed: z.array(z.object({
                id: z.number(),
                error: z.string(),
              })),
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
  hasPermission('users.delete'),
  userController.bulkDeleteUsers
);

// Get all users
userRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Users'],
    security: [{ bearerAuth: [] }],
    summary: 'Get all users with pagination and filtering',
    description: 'Returns a paginated list of users with optional filtering',
    request: {
      query: z.object({
        q: z.string().optional(),
        page: z.string().optional(),
        limit: z.string().optional(),
        sortBy: z.string().optional(),
        sortOrder: z.string().optional(),
        roles: z.string().optional(),
      }),
    },
    responses: {
      200: {
        description: 'List of users',
        content: {
          'application/json': {
            schema: userListResponseSchema,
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
  hasPermission('users.list'),
  userController.getAllUsers
);

// Get user by ID
userRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/:id',
    tags: ['Users'],
    security: [{ bearerAuth: [] }],
    summary: 'Get user by ID',
    description: 'Returns a user by their ID',
    request: {
      params: z.object({
        id: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'User details',
        content: {
          'application/json': {
            schema: userResponseSchema,
          },
        },
      },
      400: {
        description: 'Invalid user ID',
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
        description: 'User not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  hasPermission('users.view'),
  userController.getUserById
);

// Create user
userRoutes.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Users'],
    security: [{ bearerAuth: [] }],
    summary: 'Create a new user',
    description: 'Creates a new user',
    request: {
      body: {
        content: {
          'application/json': {
            schema: createUserSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: 'User created successfully',
        content: {
          'application/json': {
            schema: userResponseSchema,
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
      409: {
        description: 'Email already in use',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  hasPermission('users.create'),
  userController.createUser
);

// Update user
userRoutes.openapi(
  createRoute({
    method: 'put',
    path: '/:id',
    tags: ['Users'],
    security: [{ bearerAuth: [] }],
    summary: 'Update a user',
    description: 'Updates an existing user',
    request: {
      params: z.object({
        id: z.string(),
      }),
      body: {
        content: {
          'application/json': {
            schema: updateUserSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: 'User updated successfully',
        content: {
          'application/json': {
            schema: userResponseSchema,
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
      404: {
        description: 'User not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      409: {
        description: 'Email already in use',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  hasPermission('users.update'),
  userController.updateUser
);

// Delete user
userRoutes.openapi(
  createRoute({
    method: 'delete',
    path: '/:id',
    tags: ['Users'],
    security: [{ bearerAuth: [] }],
    summary: 'Delete a user',
    description: 'Deletes a user by their ID',
    request: {
      params: z.object({
        id: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'User deleted successfully',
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
        description: 'Invalid user ID',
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
        description: 'User not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  hasPermission('users.delete'),
  userController.deleteUser
);

// Assign roles to user
userRoutes.openapi(
  createRoute({
    method: 'post',
    path: '/:id/roles',
    tags: ['Users'],
    security: [{ bearerAuth: [] }],
    summary: 'Assign roles to a user',
    description: 'Assigns roles to an existing user',
    request: {
      params: z.object({
        id: z.string(),
      }),
      body: {
        content: {
          'application/json': {
            schema: z.object({
              roles: z.array(z.string()),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Roles assigned successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string(),
              roles: z.array(z.string()),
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
      404: {
        description: 'User not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  hasPermission('users.update'),
  userController.assignRolesToUser
);

// Check user permissions
userRoutes.openapi(
  createRoute({
    method: 'post',
    path: '/check-permissions',
    tags: ['Users'],
    security: [{ bearerAuth: [] }],
    summary: 'Check user permissions',
    description: 'Checks if the current user has the specified permissions',
    request: {
      body: {
        content: {
          'application/json': {
            schema: z.object({
              permissions: z.array(z.string()),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Permission check results',
        content: {
          'application/json': {
            schema: z.object({
              results: z.record(z.boolean()),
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
    },
  }),
  userController.checkUserPermissions
);

export default userRoutes; 