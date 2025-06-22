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
  bulkCreateUsersSchema
} from '../controllers/user.controller';
import { authenticate, hasPermission } from '../middlewares/auth';

// Define common schemas for OpenAPI documentation
const userSchema = z.object({
  id: z.number(),
  email: z.string().email(),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
  roles: z.array(z.object({
    id: z.number(),
    name: z.string()
  })).optional()
});

const userResponseSchema = z.object({
  success: z.boolean(),
  data: userSchema
});

const usersResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(userSchema)
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string()
});

const router = new OpenAPIHono();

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
      params: z.object({
        id: z.string().transform(val => parseInt(val, 10))
      })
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

// Use regular routes for the remaining endpoints
router.post('/', createUser);
router.put('/:id', updateUser);
router.delete('/:id', deleteUser);
router.post('/bulk-create', bulkCreateUsers);
router.post('/bulk-update', bulkUpdateUsers);
router.post('/bulk-delete', bulkDeleteUsers);
router.post('/:id/roles', assignRolesToUser);
router.post('/check-permissions', checkUserPermissions);
router.get('/by-role/:roleId', getUsersByRole);

export default router; 