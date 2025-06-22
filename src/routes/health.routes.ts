import { Hono } from 'hono';
import { getHealth, getLiveness, getReadiness } from '../controllers/health.controller';
import { z } from 'zod';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { cacheMiddleware } from '../middlewares/cache';
import { env } from '../config/env';

// Create router
const router = new OpenAPIHono();

// Define health check response schema
const healthResponseSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'unhealthy']),
  timestamp: z.string(),
  version: z.string(),
  uptime: z.number(),
  environment: z.string(),
  components: z.record(
    z.object({
      status: z.enum(['healthy', 'degraded', 'unhealthy']),
      details: z.record(z.any()).optional(),
      error: z.string().optional(),
    })
  ),
});

// Define simple health response schema
const simpleHealthResponseSchema = z.object({
  status: z.enum(['ok', 'error']),
  timestamp: z.string(),
  reason: z.string().optional(),
});

// Cache middleware configuration for health routes
const healthCacheOptions = {
  ttl: parseInt(env.CACHE_TTL), // Use the TTL from environment config
  prefix: 'health:',
};

// Health check route
router.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Health'],
    summary: 'Get detailed health status',
    description: 'Returns detailed health status of all system components',
    responses: {
      200: {
        description: 'System is healthy or degraded',
        content: {
          'application/json': {
            schema: healthResponseSchema,
          },
        },
      },
      503: {
        description: 'System is unhealthy',
        content: {
          'application/json': {
            schema: healthResponseSchema,
          },
        },
      },
    },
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
    summary: 'Kubernetes liveness probe',
    description: 'Checks if the application is running',
    responses: {
      200: {
        description: 'Application is running',
        content: {
          'application/json': {
            schema: simpleHealthResponseSchema,
          },
        },
      },
    },
  }),
  getLiveness
);

// Readiness probe route
router.openapi(
  createRoute({
    method: 'get',
    path: '/readyz',
    tags: ['Health'],
    summary: 'Kubernetes readiness probe',
    description: 'Checks if the application is ready to receive traffic',
    responses: {
      200: {
        description: 'Application is ready',
        content: {
          'application/json': {
            schema: simpleHealthResponseSchema,
          },
        },
      },
      503: {
        description: 'Application is not ready',
        content: {
          'application/json': {
            schema: simpleHealthResponseSchema,
          },
        },
      },
    },
  }),
  getReadiness
);

export default router; 