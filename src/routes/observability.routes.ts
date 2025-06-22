import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { 
  app as observabilityAPI,
  getObservabilityStatus,
  getMetrics,
  getTraces,
  getRateLimitStatusHandler,
  blockIpHandler,
  unblockIpHandler,
  resetRateLimitHandler
} from '../controllers/observability.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';
import { createOpenAPIApp, createOpenAPIRoute, ObservabilityStatusSchema, TracingConfigSchema, ErrorSchema } from '../utils/openapi';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { errorResponseSchema } from '../utils/validator';

// Create OpenAPI app
const openAPIApp = createOpenAPIApp();

// Define routes with OpenAPI schema
openAPIApp.openapi(
  createOpenAPIRoute('get', '/traces', {
    tags: ['observability'],
    summary: 'Get tracing configuration',
    description: 'Returns the current tracing configuration',
    responses: {
      '200': {
        description: 'Tracing configuration',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: TracingConfigSchema,
            }),
          },
        },
      },
      '401': {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: ErrorSchema,
          },
        },
      },
      '403': {
        description: 'Forbidden',
        content: {
          'application/json': {
            schema: ErrorSchema,
          },
        },
      },
      '500': {
        description: 'Server error',
        content: {
          'application/json': {
            schema: ErrorSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }), getTraces
);

openAPIApp.openapi(
  createOpenAPIRoute('get', '/status', {
    tags: ['observability'],
    summary: 'Get observability status',
    description: 'Returns the status of all observability features',
    responses: {
      '200': {
        description: 'Observability status',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: ObservabilityStatusSchema,
            }),
          },
        },
      },
      '401': {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: ErrorSchema,
          },
        },
      },
      '403': {
        description: 'Forbidden',
        content: {
          'application/json': {
            schema: ErrorSchema,
          },
        },
      },
      '500': {
        description: 'Server error',
        content: {
          'application/json': {
            schema: ErrorSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }), getObservabilityStatus
);

// Create regular Hono app
const app = new Hono();

// Apply auth middleware to all routes
app.use('*', authMiddleware);

// Get tracing configuration
app.get('/traces', permissionMiddleware('traces:read'), getTraces);

// Get all observability features status
app.get('/status', permissionMiddleware('observability:read'), getObservabilityStatus);

// Mount the OpenAPI routes for observability
app.route('/', openAPIApp);

// Add additional routes that need specific middleware
app.get('/metrics', 
  authMiddleware, 
  permissionMiddleware('metrics:read'), 
  getMetrics
);

// Rate limiter management routes with admin permission
app.get('/rate-limits/:ip',
  authMiddleware,
  permissionMiddleware('rate-limits:read'),
  getRateLimitStatusHandler
);

app.post('/rate-limits/block',
  authMiddleware,
  permissionMiddleware('rate-limits:write'),
  zValidator('json', z.object({
    ip: z.string(),
    duration: z.number().optional(),
  })),
  blockIpHandler
);

app.post('/rate-limits/unblock',
  authMiddleware,
  permissionMiddleware('rate-limits:write'),
  zValidator('json', z.object({
    ip: z.string(),
  })),
  unblockIpHandler
);

app.post('/rate-limits/reset',
  authMiddleware,
  permissionMiddleware('rate-limits:write'),
  zValidator('json', z.object({
    ip: z.string(),
  })),
  resetRateLimitHandler
);

// Define routes
export const observabilityRoutes = new OpenAPIHono()
  // Health check endpoint (public)
  .openapi(
    createRoute({
      method: 'get',
      path: '/health',
      tags: ['Observability'],
      summary: 'Health check',
      description: 'Check if the API is up and running',
      responses: {
        200: {
          description: 'API is healthy',
          content: {
            'application/json': {
              schema: z.object({
                status: z.string(),
                version: z.string(),
                environment: z.string(),
                timestamp: z.string(),
              }),
            },
          },
        },
      },
    }),
    observabilityAPI.healthCheck
  )
  
  // Get system metrics (admin only)
  .openapi(
    createRoute({
      method: 'get',
      path: '/metrics',
      tags: ['Observability'],
      summary: 'Get system metrics',
      description: 'Get system metrics (admin only)',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'System metrics',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.object({
                  uptime: z.number(),
                  memory: z.object({
                    total: z.number(),
                    free: z.number(),
                    used: z.number(),
                  }),
                  cpu: z.object({
                    usage: z.number(),
                    cores: z.number(),
                  }),
                  requests: z.object({
                    total: z.number(),
                    perMinute: z.number(),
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
          description: 'Forbidden',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    permissionMiddleware(['system:admin']),
    observabilityAPI.getSystemMetrics
  )
  
  // Get rate limit status (admin only)
  .openapi(
    createRoute({
      method: 'get',
      path: '/rate-limits',
      tags: ['Observability'],
      summary: 'Get rate limit status',
      description: 'Get rate limit status for all IPs (admin only)',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Rate limit status',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.object({
                  rateLimits: z.array(z.object({
                    ip: z.string(),
                    hits: z.number(),
                    resetTime: z.string(),
                    blocked: z.boolean(),
                  })),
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
          description: 'Forbidden',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    permissionMiddleware(['system:admin']),
    observabilityAPI.getRateLimitStatus
  )
  
  // Reset rate limit for IP (admin only)
  .openapi(
    createRoute({
      method: 'post',
      path: '/rate-limits/reset',
      tags: ['Observability'],
      summary: 'Reset rate limit for IP',
      description: 'Reset rate limit for a specific IP (admin only)',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: z.object({
                ip: z.string(),
              }),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Rate limit reset',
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
    permissionMiddleware(['system:admin']),
    observabilityAPI.resetRateLimit
  )
  
  // Block IP (admin only)
  .openapi(
    createRoute({
      method: 'post',
      path: '/rate-limits/block',
      tags: ['Observability'],
      summary: 'Block IP',
      description: 'Block a specific IP (admin only)',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: z.object({
                ip: z.string(),
              }),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'IP blocked',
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
    permissionMiddleware(['system:admin']),
    observabilityAPI.blockIp
  )
  
  // Unblock IP (admin only)
  .openapi(
    createRoute({
      method: 'post',
      path: '/rate-limits/unblock',
      tags: ['Observability'],
      summary: 'Unblock IP',
      description: 'Unblock a specific IP (admin only)',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: z.object({
                ip: z.string(),
              }),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'IP unblocked',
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
    permissionMiddleware(['system:admin']),
    observabilityAPI.unblockIp
  )
  
  // Get WebSocket status (admin only)
  .openapi(
    createRoute({
      method: 'get',
      path: '/websocket-status',
      tags: ['Observability'],
      summary: 'Get WebSocket status',
      description: 'Get WebSocket connection status and statistics (admin only)',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'WebSocket status',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                data: z.object({
                  connectedClients: z.number(),
                  connectedUsers: z.number(),
                  jobs: z.array(z.object({
                    name: z.string(),
                    interval: z.number(),
                    lastRun: z.string().datetime().nullable().optional(),
                  })),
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
          description: 'Forbidden',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    permissionMiddleware(['system:admin']),
    observabilityAPI.getWebSocketStatus
  )
  
  // Run job (admin only)
  .openapi(
    createRoute({
      method: 'post',
      path: '/jobs/:name/run',
      tags: ['Observability'],
      summary: 'Run job',
      description: 'Run a background job immediately (admin only)',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          name: z.string(),
        }),
      },
      responses: {
        200: {
          description: 'Job started',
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
        403: {
          description: 'Forbidden',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        404: {
          description: 'Job not found',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    permissionMiddleware(['system:admin']),
    observabilityAPI.runJob
  );

export default app; 