import { createRoute } from "@hono/zod-openapi";
import { z } from "zod";

/**
 * Route Template
 *
 * This file provides a template and examples for creating routes with consistent patterns.
 * Use this as a reference when creating new routes or updating existing ones.
 */

// Re-export createRoute for consistent imports
export { createRoute };

/**
 * Example route file structure
 */

/*
// Import controllers
import * as resourceController from '../controllers/resource.controller';

// Import middleware
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
import { permissionMiddleware } from '../middlewares/permission';

// Import schemas
import {
  resourceSchema,
  createResourceSchema,
  updateResourceSchema,
  resourceIdParamSchema,
  resourceResponseSchema,
  resourcesResponseSchema,
  errorResponseSchema,
  bulkCreateResourcesSchema,
  bulkUpdateResourcesSchema,
  bulkDeleteResourcesSchema,
  bulkOperationResponseSchema
} from '../schemas/resource.schema';

// Create router
const router = new OpenAPIHono();

// Apply middleware to all routes
router.use('/*', authMiddleware);
router.use('/*', tenantMiddleware);

// Apply permission middleware for specific operations
router.use('/bulk-create', permissionMiddleware('resources.create'));
router.use('/bulk-update', permissionMiddleware('resources.update'));
router.use('/bulk-delete', permissionMiddleware('resources.delete'));

// Get all resources
router.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Resources'],
    summary: 'Get all resources',
    description: 'Returns all resources for the current tenant',
    security: [{ bearerAuth: [] }],
    request: {
      query: z.object({
        page: z.string().regex(/^\d+$/).transform(Number).optional(),
        limit: z.string().regex(/^\d+$/).transform(Number).optional(),
        sortBy: z.string().optional(),
        sortOrder: z.enum(['asc', 'desc']).optional(),
        status: z.enum(['active', 'inactive', 'archived']).optional(),
        search: z.string().optional()
      })
    },
    responses: {
      200: {
        description: 'Resources retrieved successfully',
        content: {
          'application/json': {
            schema: resourcesResponseSchema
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
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  resourceController.getAllResources
);

// Get resource by ID
router.openapi(
  createRoute({
    method: 'get',
    path: '/:id',
    tags: ['Resources'],
    summary: 'Get resource by ID',
    description: 'Returns a specific resource by its ID',
    security: [{ bearerAuth: [] }],
    request: {
      params: resourceIdParamSchema
    },
    responses: {
      200: {
        description: 'Resource retrieved successfully',
        content: {
          'application/json': {
            schema: resourceResponseSchema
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
      },
      404: {
        description: 'Resource not found',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  resourceController.getResourceById
);

// Create new resource
router.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Resources'],
    summary: 'Create new resource',
    description: 'Creates a new resource for the current tenant',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: createResourceSchema
          }
        }
      }
    },
    responses: {
      201: {
        description: 'Resource created successfully',
        content: {
          'application/json': {
            schema: resourceResponseSchema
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
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  resourceController.createResource
);

// Update resource
router.openapi(
  createRoute({
    method: 'put',
    path: '/:id',
    tags: ['Resources'],
    summary: 'Update resource',
    description: 'Updates an existing resource',
    security: [{ bearerAuth: [] }],
    request: {
      params: resourceIdParamSchema,
      body: {
        content: {
          'application/json': {
            schema: updateResourceSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'Resource updated successfully',
        content: {
          'application/json': {
            schema: resourceResponseSchema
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
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      404: {
        description: 'Resource not found',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  resourceController.updateResource
);

// Delete resource
router.openapi(
  createRoute({
    method: 'delete',
    path: '/:id',
    tags: ['Resources'],
    summary: 'Delete resource',
    description: 'Deletes an existing resource',
    security: [{ bearerAuth: [] }],
    request: {
      params: resourceIdParamSchema
    },
    responses: {
      200: {
        description: 'Resource deleted successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string()
            })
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
      },
      404: {
        description: 'Resource not found',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  resourceController.deleteResource
);

// Bulk operations
router.openapi(
  createRoute({
    method: 'post',
    path: '/bulk-create',
    tags: ['Resources'],
    summary: 'Bulk create resources',
    description: 'Creates multiple resources in a single operation',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: bulkCreateResourcesSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'Resources created successfully',
        content: {
          'application/json': {
            schema: bulkOperationResponseSchema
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
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  resourceController.bulkCreateResources
);

export default router;
*/

// Example OpenAPI route definition
export const exampleRoute = {
  method: "get",
  path: "/:id",
  tags: ["Resources"],
  summary: "Get resource by ID",
  description: "Returns a specific resource by its ID",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({
      id: z.string().length(26),
    }),
  },
  responses: {
    200: {
      description: "Resource retrieved successfully",
      content: {
        "application/json": {
          schema: z.object({
            success: z.boolean(),
            data: z.object({
              id: z.string(),
              name: z.string(),
              description: z.string().optional(),
              status: z.enum(["active", "inactive", "archived"]),
              createdAt: z.string().datetime(),
              updatedAt: z.string().datetime(),
            }),
          }),
        },
      },
    },
    404: {
      description: "Resource not found",
      content: {
        "application/json": {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
  },
};
