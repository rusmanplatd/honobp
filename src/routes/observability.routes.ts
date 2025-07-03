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
import {
  // Import schemas from schema file
  healthResponseSchema,
  observabilityStatusSchema,
  tracingConfigSchema,
  webSocketStatusSchema,
  jobRequestSchema,
  jobResponseSchema
} from '../schemas/observability.schema';
import { permissionMiddleware } from '../middlewares/permission';
import { z } from 'zod';

// Create router
const router = new OpenAPIHono();

// Schema definitions
// All schemas moved to controller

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