import * as jobController from '../controllers/job.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware, anyPermissionMiddleware } from '../middlewares/permission';
import { contextPermissionMiddleware } from '../middlewares/contextPermission';
import { JobStatus } from '../utils/queue';
import { OpenAPIHono } from '@hono/zod-openapi';
import { checkResourceAccess } from '../utils/permissionUtils';

// Create router
const router = new OpenAPIHono();

// Apply auth middleware to all routes
router.use('*', authMiddleware);

// Queue management routes with tenant-specific permissions
router.get(
  '/', 
  contextPermissionMiddleware('admin.jobs.view', (c) => ({
    tenantId: c.get('tenantId'),
    action: 'view',
    resource: 'jobs'
  })), 
  jobController.getQueues
);

router.get(
  '/:queueName', 
  contextPermissionMiddleware('admin.jobs.view', (c) => ({
    tenantId: c.get('tenantId'),
    queueName: c.req.param('queueName'),
    action: 'view',
    resource: 'jobs'
  })), 
  jobController.getQueueDetails
);

router.get(
  '/:queueName/jobs/:status', 
  contextPermissionMiddleware('admin.jobs.view', (c) => ({
    tenantId: c.get('tenantId'),
    queueName: c.req.param('queueName'),
    status: c.req.param('status'),
    action: 'view',
    resource: 'jobs'
  })), 
  jobController.getJobsByStatus
);

router.get(
  '/:queueName/jobs/:jobId/details', 
  contextPermissionMiddleware('admin.jobs.view', (c) => ({
    tenantId: c.get('tenantId'),
    queueName: c.req.param('queueName'),
    jobId: c.req.param('jobId'),
    action: 'view',
    resource: 'jobs'
  })), 
  jobController.getJobDetails
);

router.post(
  '/:queueName/jobs/:jobId/retry', 
  contextPermissionMiddleware('admin.jobs.manage', (c) => ({
    tenantId: c.get('tenantId'),
    queueName: c.req.param('queueName'),
    jobId: c.req.param('jobId'),
    action: 'retry',
    resource: 'jobs'
  })), 
  jobController.retryJob
);

router.delete(
  '/:queueName/jobs/:jobId', 
  contextPermissionMiddleware('admin.jobs.manage', (c) => ({
    tenantId: c.get('tenantId'),
    queueName: c.req.param('queueName'),
    jobId: c.req.param('jobId'),
    action: 'delete',
    resource: 'jobs'
  })), 
  jobController.deleteJob
);

// Add tenant-specific job management routes
router.get(
  '/tenant/:tenantId', 
  contextPermissionMiddleware('tenant.jobs.view', (c) => ({
    tenantId: parseInt(c.req.param('tenantId')),
    userTenantId: c.get('tenantId'),
    action: 'view',
    resource: 'tenant-jobs'
  })), 
  jobController.getTenantJobs
);

// Export OpenAPI schema for documentation
export const jobOpenApiSchema = {
  paths: {
    '/': {
      get: {
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        summary: 'Get all job queues',
        description: 'Returns a list of all job queues with their statistics',
        responses: {
          '200': {
            description: 'List of job queues',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    queues: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          name: { type: 'string' },
                          stats: {
                            type: 'object',
                            properties: {
                              pending: { type: 'integer' },
                              active: { type: 'integer' },
                              completed: { type: 'integer' },
                              failed: { type: 'integer' },
                              delayed: { type: 'integer' },
                              total: { type: 'integer' },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          '401': { description: 'Unauthorized' },
          '403': { description: 'Forbidden - Insufficient permissions' },
          '500': { description: 'Internal Server Error' },
        },
      },
    },
    '/{queueName}': {
      get: {
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        summary: 'Get queue details',
        description: 'Returns details about a specific job queue including sample jobs',
        parameters: [
          {
            name: 'queueName',
            in: 'path',
            required: true,
            schema: { type: 'string' },
            description: 'Name of the queue',
          },
        ],
        responses: {
          '200': {
            description: 'Queue details',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    stats: {
                      type: 'object',
                      properties: {
                        pending: { type: 'integer' },
                        active: { type: 'integer' },
                        completed: { type: 'integer' },
                        failed: { type: 'integer' },
                        delayed: { type: 'integer' },
                        total: { type: 'integer' },
                      },
                    },
                    jobs: {
                      type: 'object',
                      properties: {
                        pending: { type: 'array', items: { $ref: '#/components/schemas/Job' } },
                        active: { type: 'array', items: { $ref: '#/components/schemas/Job' } },
                        completed: { type: 'array', items: { $ref: '#/components/schemas/Job' } },
                        failed: { type: 'array', items: { $ref: '#/components/schemas/Job' } },
                        delayed: { type: 'array', items: { $ref: '#/components/schemas/Job' } },
                      },
                    },
                  },
                },
              },
            },
          },
          '401': { description: 'Unauthorized' },
          '403': { description: 'Forbidden - Insufficient permissions' },
          '404': { description: 'Queue not found' },
          '500': { description: 'Internal Server Error' },
        },
      },
    },
    '/{queueName}/jobs/{status}': {
      get: {
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        summary: 'Get jobs by status',
        description: 'Returns a paginated list of jobs with the specified status',
        parameters: [
          {
            name: 'queueName',
            in: 'path',
            required: true,
            schema: { type: 'string' },
            description: 'Name of the queue',
          },
          {
            name: 'status',
            in: 'path',
            required: true,
            schema: {
              type: 'string',
              enum: [
                JobStatus.PENDING,
                JobStatus.ACTIVE,
                JobStatus.COMPLETED,
                JobStatus.FAILED,
                JobStatus.DELAYED,
              ],
            },
            description: 'Job status to filter by',
          },
          {
            name: 'page',
            in: 'query',
            required: false,
            schema: { type: 'string' },
            description: 'Page number',
          },
          {
            name: 'limit',
            in: 'query',
            required: false,
            schema: { type: 'string' },
            description: 'Number of items per page',
          },
        ],
        responses: {
          '200': {
            description: 'List of jobs',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    jobs: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/Job' },
                    },
                    pagination: {
                      type: 'object',
                      properties: {
                        page: { type: 'integer' },
                        limit: { type: 'integer' },
                        total: { type: 'integer' },
                        pages: { type: 'integer' },
                      },
                    },
                  },
                },
              },
            },
          },
          '400': { description: 'Bad Request - Invalid parameters' },
          '401': { description: 'Unauthorized' },
          '403': { description: 'Forbidden - Insufficient permissions' },
          '500': { description: 'Internal Server Error' },
        },
      },
    },
    '/{queueName}/jobs/{jobId}/details': {
      get: {
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        summary: 'Get job details',
        description: 'Returns detailed information about a specific job',
        parameters: [
          {
            name: 'queueName',
            in: 'path',
            required: true,
            schema: { type: 'string' },
            description: 'Name of the queue',
          },
          {
            name: 'jobId',
            in: 'path',
            required: true,
            schema: { type: 'string' },
            description: 'ID of the job',
          },
        ],
        responses: {
          '200': {
            description: 'Job details',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    job: { $ref: '#/components/schemas/Job' },
                  },
                },
              },
            },
          },
          '400': { description: 'Bad Request - Invalid parameters' },
          '401': { description: 'Unauthorized' },
          '403': { description: 'Forbidden - Insufficient permissions' },
          '404': { description: 'Job not found' },
          '500': { description: 'Internal Server Error' },
        },
      },
    },
    '/{queueName}/jobs/{jobId}/retry': {
      post: {
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        summary: 'Retry a failed job',
        description: 'Retries a job that previously failed',
        parameters: [
          {
            name: 'queueName',
            in: 'path',
            required: true,
            schema: { type: 'string' },
            description: 'Name of the queue',
          },
          {
            name: 'jobId',
            in: 'path',
            required: true,
            schema: { type: 'string' },
            description: 'ID of the job',
          },
        ],
        responses: {
          '200': {
            description: 'Job scheduled for retry',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean' },
                    message: { type: 'string' },
                  },
                },
              },
            },
          },
          '400': { description: 'Bad Request - Invalid parameters or job cannot be retried' },
          '401': { description: 'Unauthorized' },
          '403': { description: 'Forbidden - Insufficient permissions' },
          '500': { description: 'Internal Server Error' },
        },
      },
    },
    '/{queueName}/jobs/{jobId}': {
      delete: {
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        summary: 'Delete a job',
        description: 'Permanently removes a job from the queue',
        parameters: [
          {
            name: 'queueName',
            in: 'path',
            required: true,
            schema: { type: 'string' },
            description: 'Name of the queue',
          },
          {
            name: 'jobId',
            in: 'path',
            required: true,
            schema: { type: 'string' },
            description: 'ID of the job',
          },
        ],
        responses: {
          '200': {
            description: 'Job deleted successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean' },
                    message: { type: 'string' },
                  },
                },
              },
            },
          },
          '400': { description: 'Bad Request - Invalid parameters or job cannot be deleted' },
          '401': { description: 'Unauthorized' },
          '403': { description: 'Forbidden - Insufficient permissions' },
          '500': { description: 'Internal Server Error' },
        },
      },
    },
    '/tenant/{tenantId}': {
      get: {
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        summary: 'Get tenant jobs',
        description: 'Returns jobs associated with a specific tenant',
        parameters: [
          {
            name: 'tenantId',
            in: 'path',
            required: true,
            schema: { type: 'string' },
            description: 'ID of the tenant',
          },
        ],
        responses: {
          '200': {
            description: 'Tenant jobs',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    tenantId: { type: 'string' },
                    jobGroups: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          queueName: { type: 'string' },
                          status: { type: 'string' },
                          jobs: {
                            type: 'array',
                            items: { $ref: '#/components/schemas/Job' }
                          }
                        }
                      }
                    }
                  },
                },
              },
            },
          },
          '400': { description: 'Bad Request - Invalid tenant ID' },
          '401': { description: 'Unauthorized' },
          '403': { description: 'Forbidden - Insufficient permissions' },
          '500': { description: 'Internal Server Error' },
        },
      },
    },
  },
  components: {
    schemas: {
      Job: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          data: { type: 'object' },
          status: { 
            type: 'string',
            enum: [
              JobStatus.PENDING,
              JobStatus.ACTIVE,
              JobStatus.COMPLETED,
              JobStatus.FAILED,
              JobStatus.DELAYED,
            ]
          },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
          startedAt: { type: 'string', format: 'date-time' },
          completedAt: { type: 'string', format: 'date-time' },
          failedAt: { type: 'string', format: 'date-time' },
          attempts: { type: 'integer' },
          maxAttempts: { type: 'integer' },
          error: { type: 'string' },
          result: { type: 'object' },
        },
      },
    },
  },
};

export default router; 