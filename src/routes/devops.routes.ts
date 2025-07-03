/**
 * DevOps Routes
 * 
 * API routes for CI/CD pipeline management, infrastructure operations,
 * deployment tracking, and DevOps metrics.
 */

import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { DevOpsController } from '../controllers/devops.controller';
import { authMiddleware } from '../middlewares/auth';
import { rbacMiddleware } from '../middlewares/rbac';
import { rateLimitMiddleware } from '../middlewares/rateLimit';
import { tenantMiddleware } from '../middlewares/tenant';

const devopsRoutes = new OpenAPIHono();

// Apply middleware
devopsRoutes.use('*', authMiddleware);
devopsRoutes.use('*', tenantMiddleware);
devopsRoutes.use('*', rateLimitMiddleware({ max: 100, windowMs: 60000 }));

// Define schemas for OpenAPI documentation
const doraMetricsSchema = z.object({
  deploymentFrequency: z.number(),
  leadTimeForChanges: z.number(),
  changeFailureRate: z.number(),
  timeToRestore: z.number(),
  period: z.string(),
});

const pipelineSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(['pending', 'running', 'success', 'failed']),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const pipelineMetricsSchema = z.object({
  totalRuns: z.number().int(),
  successRate: z.number(),
  averageDuration: z.number(),
  lastRunStatus: z.string(),
});

const infrastructureTemplateSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  template: z.string(),
  variables: z.record(z.any()).optional(),
});

const stackSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(['creating', 'active', 'updating', 'deleting', 'failed']),
  resources: z.array(z.any()),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const deploymentSchema = z.object({
  id: z.string(),
  status: z.enum(['pending', 'deploying', 'success', 'failed', 'rolled-back']),
  environment: z.string(),
  version: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const errorResponseSchema = z.object({
  success: z.boolean().default(false),
  message: z.string(),
  error: z.object({
    type: z.string(),
    code: z.string().optional(),
    details: z.record(z.any()).optional(),
  }).optional(),
});

// Dashboard and metrics endpoints
devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/dashboard',
    tags: ['DevOps'],
    summary: 'Get DevOps dashboard data',
    description: 'Returns comprehensive DevOps dashboard metrics and data',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Dashboard data retrieved successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.object({
                metrics: doraMetricsSchema,
                pipelines: z.array(pipelineSchema),
                deployments: z.array(deploymentSchema),
                infrastructure: z.object({
                  stacks: z.number().int(),
                  resources: z.number().int(),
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
  rbacMiddleware('devops:read'),
  DevOpsController.getDashboardData
);

devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/metrics/dora',
    tags: ['DevOps'],
    summary: 'Get DORA metrics',
    description: 'Returns DevOps Research and Assessment (DORA) metrics',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'DORA metrics retrieved successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: doraMetricsSchema,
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
  rbacMiddleware('devops:read'),
  DevOpsController.getDORAMetrics
);

// Pipeline management endpoints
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
              name: z.string().min(1).max(100),
              description: z.string().optional(),
              config: z.record(z.any()),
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
              data: pipelineSchema,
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
  rbacMiddleware('devops:write'),
  DevOpsController.createPipeline
);

devopsRoutes.openapi(
  createRoute({
    method: 'post',
    path: '/pipelines/:pipelineId/trigger',
    tags: ['DevOps'],
    summary: 'Trigger pipeline',
    description: 'Triggers execution of a CI/CD pipeline',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        pipelineId: z.string(),
      }),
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
                status: z.string(),
              }),
            }),
          },
        },
      },
      404: {
        description: 'Pipeline not found',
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
  rbacMiddleware('devops:execute'),
  DevOpsController.triggerPipeline
);

devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/pipelines/:pipelineId/metrics',
    tags: ['DevOps'],
    summary: 'Get pipeline metrics',
    description: 'Returns metrics for a specific pipeline',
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
              data: pipelineMetricsSchema,
            }),
          },
        },
      },
      404: {
        description: 'Pipeline not found',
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
  rbacMiddleware('devops:read'),
  DevOpsController.getPipelineMetrics
);

devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/pipelines/runs/:runId',
    tags: ['DevOps'],
    summary: 'Get pipeline run details',
    description: 'Returns detailed information about a pipeline run',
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
              data: z.object({
                id: z.string(),
                pipelineId: z.string(),
                status: z.string(),
                logs: z.array(z.string()),
                duration: z.number(),
                createdAt: z.string().datetime(),
                completedAt: z.string().datetime().nullable(),
              }),
            }),
          },
        },
      },
      404: {
        description: 'Pipeline run not found',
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
  rbacMiddleware('devops:read'),
  DevOpsController.getPipelineRunDetails
);

// Infrastructure as Code endpoints
devopsRoutes.openapi(
  createRoute({
    method: 'post',
    path: '/infrastructure/templates',
    tags: ['DevOps'],
    summary: 'Create infrastructure template',
    description: 'Creates a new infrastructure as code template',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: infrastructureTemplateSchema,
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
                id: z.string(),
                name: z.string(),
                description: z.string().nullable(),
                createdAt: z.string().datetime(),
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
  rbacMiddleware('devops:write'),
  DevOpsController.createInfrastructureTemplate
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
              environment: z.string(),
              variables: z.record(z.any()).optional(),
            }),
          },
        },
      },
    },
    responses: {
      202: {
        description: 'Infrastructure deployment started',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.object({
                deploymentId: z.string(),
                status: z.string(),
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
  rbacMiddleware('devops:deploy'),
  DevOpsController.deployInfrastructure
);

devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/infrastructure/stacks/:stackId',
    tags: ['DevOps'],
    summary: 'Get stack status',
    description: 'Returns the status of an infrastructure stack',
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
              data: stackSchema,
            }),
          },
        },
      },
      404: {
        description: 'Stack not found',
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
  rbacMiddleware('devops:read'),
  DevOpsController.getStackStatus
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
              template: z.string().optional(),
            }),
          },
        },
      },
    },
    responses: {
      202: {
        description: 'Stack update started',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: stackSchema,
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
      404: {
        description: 'Stack not found',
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
  rbacMiddleware('devops:deploy'),
  DevOpsController.updateStack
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
      202: {
        description: 'Stack destruction started',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string(),
            }),
          },
        },
      },
      404: {
        description: 'Stack not found',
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
  rbacMiddleware('devops:deploy'),
  DevOpsController.destroyStack
);

// Deployment management endpoints
devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/deployments/:deploymentId',
    tags: ['DevOps'],
    summary: 'Get deployment status',
    description: 'Returns the status of a deployment',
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
              data: deploymentSchema,
            }),
          },
        },
      },
      404: {
        description: 'Deployment not found',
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
  rbacMiddleware('devops:read'),
  DevOpsController.getDeploymentStatus
);

devopsRoutes.openapi(
  createRoute({
    method: 'post',
    path: '/deployments/:deploymentId/rollback',
    tags: ['DevOps'],
    summary: 'Rollback deployment',
    description: 'Rolls back a deployment to the previous version',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        deploymentId: z.string(),
      }),
    },
    responses: {
      202: {
        description: 'Deployment rollback started',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.object({
                rollbackId: z.string(),
                status: z.string(),
              }),
            }),
          },
        },
      },
      404: {
        description: 'Deployment not found',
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
  rbacMiddleware('devops:deploy'),
  DevOpsController.rollbackDeployment
);

devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/deployments/:deploymentId/logs',
    tags: ['DevOps'],
    summary: 'Get deployment logs',
    description: 'Returns logs for a deployment',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        deploymentId: z.string(),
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
                logs: z.array(z.string()),
                timestamp: z.string().datetime(),
              }),
            }),
          },
        },
      },
      404: {
        description: 'Deployment not found',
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
  rbacMiddleware('devops:read'),
  DevOpsController.getDeploymentLogs
);

// Environment management endpoints
devopsRoutes.openapi(
  createRoute({
    method: 'get',
    path: '/environments/:environment',
    tags: ['DevOps'],
    summary: 'Get environment status',
    description: 'Returns the status of an environment',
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
              data: z.object({
                name: z.string(),
                status: z.string(),
                deployments: z.array(deploymentSchema),
                resources: z.array(z.any()),
                lastDeployment: z.string().datetime().nullable(),
              }),
            }),
          },
        },
      },
      404: {
        description: 'Environment not found',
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
  rbacMiddleware('devops:read'),
  DevOpsController.getEnvironmentStatus
);

export { devopsRoutes }; 