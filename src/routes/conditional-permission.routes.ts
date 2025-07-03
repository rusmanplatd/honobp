import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import * as conditionalPermissionController from '../controllers/conditional-permission.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';
import { z } from 'zod';
import {
  // Import schemas from controller
  createConditionalPermissionSchema,
  updateConditionalPermissionSchema,
  conditionalPermissionSchema,
  conditionalPermissionResponseSchema,
  conditionalPermissionsResponseSchema
} from '../controllers/conditional-permission.controller';

const router = new OpenAPIHono();

// Apply auth middleware to all routes
router.use('*', authMiddleware);

// Error response schema
const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string()
});

// Success response schema
const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string()
});

// Get all conditional permissions
router.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Conditional Permissions'],
    summary: 'Get all conditional permissions',
    description: 'Returns all conditional permissions for the current tenant',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Conditional permissions retrieved successfully',
        content: {
          'application/json': {
            schema: conditionalPermissionsResponseSchema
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
    }
  }),
  conditionalPermissionController.getAllConditionalPermissions
);

// Get conditional permission by ID
router.openapi(
  createRoute({
    method: 'get',
    path: '/{id}',
    tags: ['Conditional Permissions'],
    summary: 'Get conditional permission by ID',
    description: 'Returns a specific conditional permission by its ID',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string()
      })
    },
    responses: {
      200: {
        description: 'Conditional permission retrieved successfully',
        content: {
          'application/json': {
            schema: conditionalPermissionResponseSchema
          }
        }
      },
      404: {
        description: 'Conditional permission not found',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  conditionalPermissionController.getConditionalPermissionById
);

// Create conditional permission
router.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Conditional Permissions'],
    summary: 'Create conditional permission',
    description: 'Create a new conditional permission',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: createConditionalPermissionSchema
          }
        }
      }
    },
    responses: {
      201: {
        description: 'Conditional permission created successfully',
        content: {
          'application/json': {
            schema: conditionalPermissionResponseSchema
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
    }
  }),
  conditionalPermissionController.createConditionalPermission
);

// Update conditional permission
router.openapi(
  createRoute({
    method: 'put',
    path: '/{id}',
    tags: ['Conditional Permissions'],
    summary: 'Update conditional permission',
    description: 'Update an existing conditional permission',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string()
      }),
      body: {
        content: {
          'application/json': {
            schema: updateConditionalPermissionSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'Conditional permission updated successfully',
        content: {
          'application/json': {
            schema: conditionalPermissionResponseSchema
          }
        }
      },
      404: {
        description: 'Conditional permission not found',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  conditionalPermissionController.updateConditionalPermission
);

// Delete conditional permission
router.openapi(
  createRoute({
    method: 'delete',
    path: '/{id}',
    tags: ['Conditional Permissions'],
    summary: 'Delete conditional permission',
    description: 'Delete a conditional permission',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string()
      })
    },
    responses: {
      200: {
        description: 'Conditional permission deleted successfully',
        content: {
          'application/json': {
            schema: successResponseSchema
          }
        }
      },
      404: {
        description: 'Conditional permission not found',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  conditionalPermissionController.deleteConditionalPermission
);

// Test conditional permission
router.openapi(
  createRoute({
    method: 'post',
    path: '/{id}/test',
    tags: ['Conditional Permissions'],
    summary: 'Test conditional permission',
    description: 'Test if a conditional permission evaluates to true for given context',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string()
      }),
      body: {
        content: {
          'application/json': {
            schema: z.object({
              context: z.record(z.any()).describe('Context data for evaluation')
            })
          }
        }
      }
    },
    responses: {
      200: {
        description: 'Conditional permission test result',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              result: z.boolean(),
              message: z.string().optional()
            })
          }
        }
      },
      404: {
        description: 'Conditional permission not found',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  conditionalPermissionController.testConditionalPermission
);

// Get conditional permissions by role
router.openapi(
  createRoute({
    method: 'get',
    path: '/role/{roleId}',
    tags: ['Conditional Permissions'],
    summary: 'Get conditional permissions by role',
    description: 'Returns all conditional permissions for a specific role',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        roleId: z.string()
      })
    },
    responses: {
      200: {
        description: 'Conditional permissions retrieved successfully',
        content: {
          'application/json': {
            schema: conditionalPermissionsResponseSchema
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
    }
  }),
  conditionalPermissionController.getConditionalPermissionsByRole
);

// Apply permission middleware to specific routes
router.use('/', permissionMiddleware('conditional-permissions.list'));
router.use('/:id', permissionMiddleware('conditional-permissions.view'));
router.use('/', permissionMiddleware('conditional-permissions.create'));
router.use('/:id', permissionMiddleware('conditional-permissions.update'));
router.use('/:id', permissionMiddleware('conditional-permissions.delete'));
router.use('/:id/test', permissionMiddleware('conditional-permissions.test'));
router.use('/role/:roleId', permissionMiddleware('conditional-permissions.list'));

export default router; 