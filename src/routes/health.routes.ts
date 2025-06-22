import { getHealth, getLiveness, getReadiness, renderHealthDashboard } from '../controllers/health.controller';
import { cacheMiddleware } from '../middlewares/cache';
import { env } from '../config/env';
import { OpenAPIHono } from '@hono/zod-openapi';

// Create router
const router = new OpenAPIHono();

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