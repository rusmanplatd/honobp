import { getHealth, getLiveness, getReadiness, renderHealthDashboard } from '../controllers/health.controller';
import { cacheMiddleware } from '../middlewares/cache';
import { env } from '../config/env';
import { OpenAPIHono } from '@hono/zod-openapi';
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
  ttl: parseInt(env.CACHE_TTL), // Use the TTL from environment config
  prefix: 'health:',
};

// Health check route
router.get('/', env.CACHE_ENABLED ? cacheMiddleware(healthCacheOptions) : (c, next) => next(), getHealth);

// Liveness probe route
router.get('/livez', getLiveness);

// Readiness probe route
router.get('/readyz', getReadiness);

// Health dashboard route
router.get('/dashboard', renderHealthDashboard);

export default router; 