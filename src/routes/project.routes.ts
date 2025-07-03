import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
import * as projectController from '../controllers/project.controller';

const router = new OpenAPIHono();

// Apply authentication and tenant middleware to all routes
router.use('/*', authMiddleware);
router.use('/*', tenantMiddleware);

// Define schemas for OpenAPI documentation based on actual database schema
const projectSchema = z.object({
  id: z.string().length(26),
  tenantId: z.string().length(26).nullable(),
  name: z.string().min(1).max(100),
  description: z.string().nullable(),
  imageUrl: z.string().max(255).nullable(),
  imageAlt: z.string().max(255).nullable(),
  status: z.string().max(50).default('active'),
  priority: z.number().int().nullable(),
  startDate: z.string().datetime().nullable(),
  endDate: z.string().datetime().nullable(),
  completedAt: z.string().datetime().nullable(),
  tags: z.array(z.any()).default([]),
  metadata: z.record(z.any()).nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  createdBy: z.string().length(26).nullable(),
  updatedBy: z.string().length(26).nullable(),
});

const createProjectSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  imageUrl: z.string().url().optional(),
  imageAlt: z.string().optional(),
  status: z.enum(['active', 'inactive', 'completed', 'on-hold']).optional(),
  priority: z.number().int().min(0).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  tags: z.array(z.string()).optional(),
  metadata: z.record(z.any()).optional(),
  serviceIds: z.array(z.string()).optional(),
});

const updateProjectSchema = createProjectSchema.partial();

const projectIdParamSchema = z.object({
  id: z.string().length(26),
});

const projectResponseSchema = z.object({
  success: z.boolean(),
  data: projectSchema,
});

const projectsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(projectSchema),
});

const featureStatusResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    enabled: z.boolean(),
  }),
});

const serviceSchema = z.object({
  id: z.string().length(26),
  tenantId: z.string().length(26).nullable(),
  name: z.string().max(100),
  description: z.string().nullable(),
  category: z.string().max(50),
  icon: z.string().max(100).nullable(),
  color: z.string().max(20).nullable(),
  status: z.string().max(50).default('active'),
  metadata: z.record(z.any()).nullable(),
  order: z.number().int().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  createdBy: z.string().length(26).nullable(),
  updatedBy: z.string().length(26).nullable(),
});

const servicesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(serviceSchema),
});

const errorResponseSchema = z.object({
  success: z.boolean().default(false),
  message: z.string(),
  errors: z.array(z.any()).optional(),
});

// Get all projects
router.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Projects'],
    summary: 'Get all projects',
    description: 'Returns all projects for the current tenant',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Projects retrieved successfully',
        content: {
          'application/json': {
            schema: projectsResponseSchema,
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
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  projectController.getProjects
);

// Get project images feature status
router.openapi(
  createRoute({
    method: 'get',
    path: '/features/images/status',
    tags: ['Projects'],
    summary: 'Get project images feature status',
    description: 'Returns the status of the project images feature',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Feature status retrieved successfully',
        content: {
          'application/json': {
            schema: featureStatusResponseSchema,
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
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  projectController.getProjectImagesFeatureStatus
);

// Toggle project images feature
router.openapi(
  createRoute({
    method: 'post',
    path: '/features/images/toggle',
    tags: ['Projects'],
    summary: 'Toggle project images feature',
    description: 'Toggles the project images feature on/off',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Feature toggled successfully',
        content: {
          'application/json': {
            schema: featureStatusResponseSchema,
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
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  projectController.toggleProjectImagesFeature
);

// Get project by ID
router.openapi(
  createRoute({
    method: 'get',
    path: '/:id',
    tags: ['Projects'],
    summary: 'Get project by ID',
    description: 'Returns a specific project by its ID',
    security: [{ bearerAuth: [] }],
    request: {
      params: projectIdParamSchema,
    },
    responses: {
      200: {
        description: 'Project retrieved successfully',
        content: {
          'application/json': {
            schema: projectResponseSchema,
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
      404: {
        description: 'Project not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  projectController.getProjectById
);

// Get services for a project
router.openapi(
  createRoute({
    method: 'get',
    path: '/:id/services',
    tags: ['Projects'],
    summary: 'Get project services',
    description: 'Returns all services associated with a specific project',
    security: [{ bearerAuth: [] }],
    request: {
      params: projectIdParamSchema,
    },
    responses: {
      200: {
        description: 'Project services retrieved successfully',
        content: {
          'application/json': {
            schema: servicesResponseSchema,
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
      404: {
        description: 'Project not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  projectController.getProjectServices
);

// Create new project
router.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Projects'],
    summary: 'Create new project',
    description: 'Creates a new project for the current tenant',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: createProjectSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: 'Project created successfully',
        content: {
          'application/json': {
            schema: projectResponseSchema,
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
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  projectController.createProject
);

// Update project
router.openapi(
  createRoute({
    method: 'put',
    path: '/:id',
    tags: ['Projects'],
    summary: 'Update project',
    description: 'Updates an existing project',
    security: [{ bearerAuth: [] }],
    request: {
      params: projectIdParamSchema,
      body: {
        content: {
          'application/json': {
            schema: updateProjectSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Project updated successfully',
        content: {
          'application/json': {
            schema: projectResponseSchema,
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
      404: {
        description: 'Project not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  projectController.updateProject
);

// Delete project
router.openapi(
  createRoute({
    method: 'delete',
    path: '/:id',
    tags: ['Projects'],
    summary: 'Delete project',
    description: 'Deletes an existing project',
    security: [{ bearerAuth: [] }],
    request: {
      params: projectIdParamSchema,
    },
    responses: {
      200: {
        description: 'Project deleted successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string(),
            }),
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
      404: {
        description: 'Project not found',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  projectController.deleteProject
);

export default router; 