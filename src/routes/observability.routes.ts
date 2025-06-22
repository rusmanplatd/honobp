import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import {
  getMetrics,
  getHealth,
  getCacheDashboard,
  getObservabilityStatus,
  getTracingConfig,
  getWebSocketStatus,
  runJob,
  getTraces,
  getRateLimitStatusHandler,
  blockIpHandler,
  unblockIpHandler,
  resetRateLimitHandler,
  getRateLimitStatusSchema as getRateLimitStatusSchemaObj,
  blockIpSchema as blockIpSchemaObj,
  unblockIpSchema as unblockIpSchemaObj,
  resetRateLimitSchema as resetRateLimitSchemaObj
} from '../controllers/observability.controller';
import { permissionMiddleware } from '../middlewares/permission';
import { z } from 'zod';

// Create router
const router = new OpenAPIHono();

// Schema definitions
const healthResponseSchema = z.object({
  status: z.string(),
  timestamp: z.string()
});

const observabilityStatusSchema = z.object({
  success: z.boolean(),
  data: z.object({
    metrics: z.object({
      enabled: z.boolean(),
      port: z.number(),
      endpoint: z.string(),
      exporter: z.string(),
      mimir: z.boolean(),
      mimirEndpoint: z.string().nullable()
    }),
    tracing: z.object({
      enabled: z.boolean(),
      exporter: z.string(),
      endpoint: z.string().nullable(),
      serviceName: z.string(),
      serviceVersion: z.string(),
      tempo: z.boolean()
    }),
    health: z.object({
      enabled: z.boolean(),
      endpoints: z.object({
        health: z.string(),
        liveness: z.string(),
        readiness: z.string()
      })
    }),
    logging: z.object({
      level: z.string(),
      colors: z.boolean(),
      loki: z.boolean(),
      lokiEndpoint: z.string().nullable()
    }),
    lgtmStack: z.object({
      enabled: z.boolean(),
      loki: z.boolean(),
      grafana: z.boolean(),
      tempo: z.boolean(),
      mimir: z.boolean()
    })
  })
});

const tracingConfigSchema = z.object({
  success: z.boolean(),
  data: z.object({
    enabled: z.boolean(),
    exporter: z.string(),
    endpoint: z.string().nullable()
  })
});

const webSocketStatusSchema = z.object({
  success: z.boolean(),
  data: z.object({
    enabled: z.boolean(),
    connections: z.number(),
    devices: z.number()
  })
});

const jobRequestSchema = z.object({
  jobName: z.string()
});

const jobResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  jobName: z.string().optional()
});

// Apply permission middleware to all routes except metrics and health
router.get('/metrics', getMetrics);

router.openapi(
  createRoute({
    method: 'get',
    path: '/health',
    tags: ['Observability'],
    summary: 'Get health status',
    description: 'Returns the health status of the application',
    responses: {
      200: {
        description: 'Health status retrieved successfully',
        content: {
          'application/json': {
            schema: healthResponseSchema
          }
        }
      }
    }
  }),
  getHealth
);

// Protected routes
router.use('/observability/*', permissionMiddleware('observability:admin'));
router.use('/tracing/*', permissionMiddleware('observability:admin'));
router.use('/jobs/*', permissionMiddleware('observability:admin'));
router.use('/cache-dashboard', permissionMiddleware('observability:admin'));
router.use('/rate-limits/*', permissionMiddleware('observability:admin'));

// Observability routes
router.openapi(
  createRoute({
    method: 'get',
    path: '/observability/status',
    tags: ['Observability'],
    summary: 'Get observability status',
    description: 'Returns the status of all observability components',
    responses: {
      200: {
        description: 'Observability status retrieved successfully',
        content: {
          'application/json': {
            schema: observabilityStatusSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  getObservabilityStatus
);

router.openapi(
  createRoute({
    method: 'get',
    path: '/tracing/config',
    tags: ['Observability'],
    summary: 'Get tracing configuration',
    description: 'Returns the tracing configuration',
    responses: {
      200: {
        description: 'Tracing configuration retrieved successfully',
        content: {
          'application/json': {
            schema: tracingConfigSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  getTracingConfig
);

router.openapi(
  createRoute({
    method: 'get',
    path: '/websocket/status',
    tags: ['Observability'],
    summary: 'Get WebSocket status',
    description: 'Returns the status of WebSocket connections',
    responses: {
      200: {
        description: 'WebSocket status retrieved successfully',
        content: {
          'application/json': {
            schema: webSocketStatusSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  getWebSocketStatus
);

router.openapi(
  createRoute({
    method: 'post',
    path: '/jobs/run',
    tags: ['Observability'],
    summary: 'Run a scheduled job',
    description: 'Triggers a scheduled job to run immediately',
    request: {
      body: {
        content: {
          'application/json': {
            schema: jobRequestSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'Job triggered successfully',
        content: {
          'application/json': {
            schema: jobResponseSchema
          }
        }
      },
      400: {
        description: 'Invalid request',
        content: {
          'application/json': {
            schema: jobResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: jobResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  runJob
);

router.get('/cache-dashboard', getCacheDashboard);

// Rate limit routes
// Get rate limit status
router.get('/rate-limits/:ip', getRateLimitStatusHandler);

// Block IP
router.post('/rate-limits/block', blockIpHandler);

// Unblock IP
router.post('/rate-limits/unblock', unblockIpHandler);

// Reset rate limit
router.post('/rate-limits/reset', resetRateLimitHandler);

export default router; 