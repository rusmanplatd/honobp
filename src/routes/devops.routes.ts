/**
 * DevOps Routes
 * 
 * API routes for CI/CD pipeline management, infrastructure operations,
 * deployment tracking, and DevOps metrics.
 */

import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import * as devOpsController from '../controllers/devops.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';
import { tenantMiddleware } from '../middlewares/tenant';
import {
  // Import schemas from schema file
  doraMetricsSchema,
  pipelineSchema,
  pipelineMetricsSchema,
  infrastructureTemplateSchema,
  stackSchema,
  deploymentSchema,
  errorResponseSchema
} from '../schemas/devops.schema';

const devopsRoutes = new OpenAPIHono();

// Apply middleware
devopsRoutes.use('*', authMiddleware);
devopsRoutes.use('*', tenantMiddleware);

// Dashboard route
devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/dashboard',
    tags: ['DevOps'],
    summary: 'Get DevOps dashboard',
    description: 'Retrieves DevOps dashboard data with metrics and status',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Dashboard data retrieved successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.object({
                dora: z.object({
                  deploymentFrequency: z.number(),
                  leadTime: z.number(),
                  changeFailureRate: z.number(),
                  mttr: z.number(),
                }),
                pipelines: z.array(z.any()),
                environments: z.array(z.any()),
                deployments: z.array(z.any()),
                trends: z.any(),
                lastUpdated: z.string(),
              }),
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
      403: {
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.getDashboardData
);

// Pipeline routes
devopsRoutes.openapi(
  createRoute({
    method: 'post',
    path: '/pipelines',
    tags: ['DevOps'],
    summary: 'Create pipeline',
    description: 'Creates a new CI/CD pipeline',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: z.object({
              name: z.string(),
              description: z.string().optional(),
              repository: z.string(),
              stages: z.array(z.any()),
              configuration: z.any().optional(),
              environments: z.array(z.string()).optional(),
            }),
          },
        },
      },
    },
    responses: {
      201: {
        description: 'Pipeline created successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.object({
                pipelineId: z.string(),
              }),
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
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.createPipeline
);

devopsRoutes.openapi(
  createRoute({
    method: 'post',
    path: '/pipelines/:pipelineId/trigger',
    tags: ['DevOps'],
    summary: 'Trigger pipeline',
    description: 'Triggers a pipeline execution',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        pipelineId: z.string(),
      }),
      body: {
        content: {
          'application/json': {
            schema: z.object({
              environment: z.string().optional(),
              variables: z.record(z.any()).optional(),
              branch: z.string().optional(),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Pipeline triggered successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.object({
                runId: z.string(),
              }),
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
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.triggerPipeline
);

devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/pipelines/:pipelineId/metrics',
    tags: ['DevOps'],
    summary: 'Get pipeline metrics',
    description: 'Retrieves metrics for a specific pipeline',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        pipelineId: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'Pipeline metrics retrieved successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.any(),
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
      403: {
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.getPipelineMetrics
);

// Infrastructure routes
devopsRoutes.openapi(
  createRoute({
    method: 'post',
    path: '/infrastructure/templates',
    tags: ['DevOps'],
    summary: 'Create infrastructure template',
    description: 'Creates a new infrastructure template',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: z.object({
              name: z.string(),
              description: z.string().optional(),
              provider: z.string(),
              template: z.any(),
              variables: z.record(z.any()).optional(),
              outputs: z.record(z.any()).optional(),
            }),
          },
        },
      },
    },
    responses: {
      201: {
        description: 'Infrastructure template created successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.object({
                templateId: z.string(),
              }),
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
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.createInfrastructureTemplate
);

devopsRoutes.openapi(
  createRoute({
    method: 'post',
    path: '/infrastructure/deploy',
    tags: ['DevOps'],
    summary: 'Deploy infrastructure',
    description: 'Deploys infrastructure using a template',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: z.object({
              templateId: z.string(),
              stackName: z.string(),
              environment: z.string(),
              variables: z.record(z.any()).optional(),
              dryRun: z.boolean().optional(),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Infrastructure deployment started',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.any(),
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
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.deployInfrastructure
);

// Stack management routes
devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/infrastructure/stacks/:stackId',
    tags: ['DevOps'],
    summary: 'Get stack status',
    description: 'Retrieves the status of an infrastructure stack',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        stackId: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'Stack status retrieved successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.any(),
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
      403: {
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.getStackStatus
);

devopsRoutes.openapi(
  createRoute({
    method: 'put',
    path: '/infrastructure/stacks/:stackId',
    tags: ['DevOps'],
    summary: 'Update stack',
    description: 'Updates an infrastructure stack',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        stackId: z.string(),
      }),
      body: {
        content: {
          'application/json': {
            schema: z.object({
              variables: z.record(z.any()).optional(),
              dryRun: z.boolean().optional(),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Stack update initiated',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.any(),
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
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.updateStack
);

devopsRoutes.openapi(
  createRoute({
    method: 'delete',
    path: '/infrastructure/stacks/:stackId',
    tags: ['DevOps'],
    summary: 'Destroy stack',
    description: 'Destroys an infrastructure stack',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        stackId: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'Stack destruction initiated',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.any(),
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
      403: {
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.destroyStack
);

// Deployment routes
devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/deployments/:deploymentId',
    tags: ['DevOps'],
    summary: 'Get deployment status',
    description: 'Retrieves the status of a deployment',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        deploymentId: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'Deployment status retrieved successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.any(),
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
      403: {
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.getDeploymentStatus
);

devopsRoutes.openapi(
  createRoute({
    method: 'post',
    path: '/deployments/:deploymentId/rollback',
    tags: ['DevOps'],
    summary: 'Rollback deployment',
    description: 'Rolls back a deployment to a previous version',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        deploymentId: z.string(),
      }),
      body: {
        content: {
          'application/json': {
            schema: z.object({
              version: z.string(),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Deployment rollback initiated',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.any(),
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
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.rollbackDeployment
);

devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/deployments/:deploymentId/logs',
    tags: ['DevOps'],
    summary: 'Get deployment logs',
    description: 'Retrieves logs for a deployment',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        deploymentId: z.string(),
      }),
      query: z.object({
        limit: z.string().optional(),
        offset: z.string().optional(),
      }),
    },
    responses: {
      200: {
        description: 'Deployment logs retrieved successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.object({
                logs: z.array(z.any()),
                pagination: z.object({
                  limit: z.number(),
                  offset: z.number(),
                  total: z.number(),
                }),
              }),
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
      403: {
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.getDeploymentLogs
);

// Environment and metrics routes
devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/environments/:environment',
    tags: ['DevOps'],
    summary: 'Get environment status',
    description: 'Retrieves the status of an environment',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        environment: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'Environment status retrieved successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.any(),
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
      403: {
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.getEnvironmentStatus
);

devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/metrics/dora',
    tags: ['DevOps'],
    summary: 'Get DORA metrics',
    description: 'Retrieves DORA (DevOps Research and Assessment) metrics',
    security: [{ bearerAuth: [] }],
    request: {
      query: z.object({
        timeRange: z.string().optional(),
      }),
    },
    responses: {
      200: {
        description: 'DORA metrics retrieved successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.any(),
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
      403: {
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.getDORAMetrics
);

devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/pipelines/runs/:runId',
    tags: ['DevOps'],
    summary: 'Get pipeline run details',
    description: 'Retrieves detailed information about a pipeline run',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        runId: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'Pipeline run details retrieved successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.any(),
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
      403: {
        description: 'Forbidden - Insufficient permissions',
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
  devOpsController.getPipelineRunDetails
);

export { devopsRoutes }; 