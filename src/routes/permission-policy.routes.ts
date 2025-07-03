import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import * as permissionPolicyController from '../controllers/permission-policy.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';
import { z } from 'zod';
import {
  // Import schemas from controller
  createPolicySchema,
  updatePolicySchema,
  policySchema,
  policyResponseSchema,
  policiesResponseSchema,
  rolePolicyAssignmentSchema
} from '../controllers/permission-policy.controller';

const router = new OpenAPIHono();

// Apply auth middleware to all routes
router.use('*', authMiddleware);

// Get all policies
router.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Permission Policies'],
    summary: 'Get all policies',
    description: 'Returns all permission policies for the current tenant',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Policies retrieved successfully',
        content: {
          'application/json': {
            schema: policiesResponseSchema
          }
        }
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string()
            })
          }
        }
      }
    }
  }),
  permissionPolicyController.getAllPolicies
);

// Get policy by ID
router.openapi(
  createRoute({
    method: 'get',
    path: '/{id}',
    tags: ['Permission Policies'],
    summary: 'Get policy by ID',
    description: 'Returns a specific permission policy by its ID',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string()
      })
    },
    responses: {
      200: {
        description: 'Policy retrieved successfully',
        content: {
          'application/json': {
            schema: policyResponseSchema
          }
        }
      },
      404: {
        description: 'Policy not found',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string()
            })
          }
        }
      }
    }
  }),
  permissionPolicyController.getPolicyById
);

// Create policy
router.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Permission Policies'],
    summary: 'Create policy',
    description: 'Create a new permission policy',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: createPolicySchema
          }
        }
      }
    },
    responses: {
      201: {
        description: 'Policy created successfully',
        content: {
          'application/json': {
            schema: policyResponseSchema
          }
        }
      },
      400: {
        description: 'Invalid input',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string()
            })
          }
        }
      }
    }
  }),
  permissionPolicyController.createPolicy
);

// Update policy
router.openapi(
  createRoute({
    method: 'put',
    path: '/{id}',
    tags: ['Permission Policies'],
    summary: 'Update policy',
    description: 'Update an existing permission policy',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string()
      }),
      body: {
        content: {
          'application/json': {
            schema: updatePolicySchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'Policy updated successfully',
        content: {
          'application/json': {
            schema: policyResponseSchema
          }
        }
      },
      404: {
        description: 'Policy not found',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string()
            })
          }
        }
      }
    }
  }),
  permissionPolicyController.updatePolicy
);

// Delete policy
router.openapi(
  createRoute({
    method: 'delete',
    path: '/{id}',
    tags: ['Permission Policies'],
    summary: 'Delete policy',
    description: 'Delete a permission policy',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string()
      })
    },
    responses: {
      200: {
        description: 'Policy deleted successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string()
            })
          }
        }
      },
      404: {
        description: 'Policy not found',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string()
            })
          }
        }
      }
    }
  }),
  permissionPolicyController.deletePolicy
);

// Assign policy to role
router.openapi(
  createRoute({
    method: 'post',
    path: '/assign',
    tags: ['Permission Policies'],
    summary: 'Assign policy to role',
    description: 'Assign a permission policy to a role',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: rolePolicyAssignmentSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'Policy assigned successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string()
            })
          }
        }
      },
      400: {
        description: 'Invalid input',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string()
            })
          }
        }
      }
    }
  }),
  permissionPolicyController.assignPolicyToRole
);

// Remove policy from role
router.openapi(
  createRoute({
    method: 'post',
    path: '/remove',
    tags: ['Permission Policies'],
    summary: 'Remove policy from role',
    description: 'Remove a permission policy from a role',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: rolePolicyAssignmentSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'Policy removed successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string()
            })
          }
        }
      },
      400: {
        description: 'Invalid input',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string()
            })
          }
        }
      }
    }
  }),
  permissionPolicyController.removePolicyFromRole
);

// Get policies by role ID
router.openapi(
  createRoute({
    method: 'get',
    path: '/role/{roleId}',
    tags: ['Permission Policies'],
    summary: 'Get policies by role ID',
    description: 'Returns all policies assigned to a specific role',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        roleId: z.string()
      })
    },
    responses: {
      200: {
        description: 'Policies retrieved successfully',
        content: {
          'application/json': {
            schema: policiesResponseSchema
          }
        }
      },
      404: {
        description: 'Role not found',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string()
            })
          }
        }
      }
    }
  }),
  permissionPolicyController.getPoliciesByRoleId
);

// Apply permission middleware to specific routes
router.use('/', permissionMiddleware('policies.list'));
router.use('/:id', permissionMiddleware('policies.view'));
router.use('/', permissionMiddleware('policies.create'));
router.use('/:id', permissionMiddleware('policies.update'));
router.use('/:id', permissionMiddleware('policies.delete'));
router.use('/assign', permissionMiddleware('policies.assign'));
router.use('/remove', permissionMiddleware('policies.remove'));
router.use('/role/:roleId', permissionMiddleware('policies.list'));

export default router; 