import { jobController } from '../controllers/job.controller';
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
  jobController.getQueues.bind(jobController)
);

router.get(
  '/:queueName', 
  contextPermissionMiddleware('admin.jobs.view', (c) => ({
    tenantId: c.get('tenantId'),
    queueName: c.req.param('queueName'),
    action: 'view',
    resource: 'jobs'
  })), 
  jobController.getQueueDetails.bind(jobController)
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
  jobController.getJobsByStatus.bind(jobController)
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
  jobController.getJobDetails.bind(jobController)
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
  jobController.retryJob.bind(jobController)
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
  jobController.deleteJob.bind(jobController)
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
  jobController.getTenantJobs.bind(jobController)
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
                    pagination: { $ref: '#/components/schemas/Pagination' },
                  },
                },
              },
            },
          },
          '400': { description: 'Invalid status' },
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
        description: 'Returns details about a specific job',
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
          '400': { description: 'Failed to retry job' },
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
        description: 'Deletes a job from the queue',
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
          '400': { description: 'Failed to delete job' },
          '401': { description: 'Unauthorized' },
          '403': { description: 'Forbidden - Insufficient permissions' },
          '500': { description: 'Internal Server Error' },
        },
      },
    },
  },
  schemas: {
    Job: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        queueName: { type: 'string' },
        data: { type: 'object', additionalProperties: true },
        status: {
          type: 'string',
          enum: [
            JobStatus.PENDING,
            JobStatus.ACTIVE,
            JobStatus.COMPLETED,
            JobStatus.FAILED,
            JobStatus.DELAYED,
          ],
        },
        createdAt: { type: 'string', format: 'date-time' },
        updatedAt: { type: 'string', format: 'date-time' },
        startedAt: { type: 'string', format: 'date-time' },
        completedAt: { type: 'string', format: 'date-time' },
        failedAt: { type: 'string', format: 'date-time' },
        attempts: { type: 'integer' },
        maxAttempts: { type: 'integer' },
        error: { type: 'string' },
      },
      required: ['id', 'queueName', 'data', 'status', 'createdAt', 'attempts', 'maxAttempts'],
    },
    Pagination: {
      type: 'object',
      properties: {
        page: { type: 'integer' },
        limit: { type: 'integer' },
        total: { type: 'integer' },
        pages: { type: 'integer' },
      },
      required: ['page', 'limit', 'total', 'pages'],
    },
  },
};

export default router; 