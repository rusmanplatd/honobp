import { getHealth, getLiveness, getReadiness, renderHealthDashboard } from '../controllers/health.controller';
import { cacheMiddleware } from '../middlewares/cache';
import { env } from '../config/env';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';

// Create router
const router = new OpenAPIHono();

// Define schemas for OpenAPI documentation
const healthResponseSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'unhealthy']),
  timestamp: z.string(),
  version: z.string(),
  uptime: z.number(),
  components: z.record(z.object({
    status: z.enum(['healthy', 'degraded', 'unhealthy']),
    details: z.record(z.any()).optional(),
    error: z.string().optional()
  })),
  environment: z.string()
});

const livenessResponseSchema = z.object({
  status: z.enum(['alive', 'down']),
  uptime: z.number(),
  timestamp: z.string()
});

const readinessResponseSchema = z.object({
  status: z.enum(['ready', 'not-ready']),
  timestamp: z.string(),
  details: z.record(z.object({
    status: z.enum(['ready', 'not-ready']),
    message: z.string().optional()
  }))
});

// Cache middleware configuration for health routes
const healthCacheOptions = {
  ttl: env.CACHE_TTL ? parseInt(env.CACHE_TTL) : 300, // Use the TTL from environment config or default to 5 minutes
  prefix: 'health:',
};

// Health check route
router.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Health'],
    summary: 'Get health status',
    description: 'Returns the overall health status of the application and its components',
    responses: {
      200: {
        description: 'Health status retrieved successfully',
        content: {
          'application/json': {
            schema: healthResponseSchema
          }
        }
      },
      503: {
        description: 'Service unavailable',
        content: {
          'application/json': {
            schema: healthResponseSchema
          }
        }
      }
    }
  }),
  env.CACHE_ENABLED ? cacheMiddleware(healthCacheOptions) : (c, next) => next(),
  getHealth
);

// Liveness probe route
router.openapi(
  createRoute({
    method: 'get',
    path: '/livez',
    tags: ['Health'],
    summary: 'Liveness probe',
    description: 'Kubernetes liveness probe endpoint to check if the application is alive',
    responses: {
      200: {
        description: 'Application is alive',
        content: {
          'application/json': {
            schema: livenessResponseSchema
          }
        }
      },
      503: {
        description: 'Application is down',
        content: {
          'application/json': {
            schema: livenessResponseSchema
          }
        }
      }
    }
  }),
  getLiveness
);

// Readiness probe route
router.openapi(
  createRoute({
    method: 'get',
    path: '/readyz',
    tags: ['Health'],
    summary: 'Readiness probe',
    description: 'Kubernetes readiness probe endpoint to check if the application is ready to serve traffic',
    responses: {
      200: {
        description: 'Application is ready',
        content: {
          'application/json': {
            schema: readinessResponseSchema
          }
        }
      },
      503: {
        description: 'Application is not ready',
        content: {
          'application/json': {
            schema: readinessResponseSchema
          }
        }
      }
    }
  }),
  getReadiness
);

// Health dashboard route
router.openapi(
  createRoute({
    method: 'get',
    path: '/dashboard',
    tags: ['Health'],
    summary: 'Health dashboard',
    description: 'Returns an HTML dashboard showing the health status of all components',
    responses: {
      200: {
        description: 'Health dashboard HTML',
        content: {
          'text/html': {
            schema: z.string()
          }
        }
      }
    }
  }),
  renderHealthDashboard
);

export default router; 