import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { getPrometheusMetrics, getMetrics, getCacheMetrics } from '../controllers/metrics.controller';
import { cacheMetricsResponseSchema, errorResponseSchema } from '../schemas/metrics.schema';
import { z } from 'zod';

// Create OpenAPI app
const router = new OpenAPIHono();

// Use regular route for metrics endpoint since it returns text/plain
// OpenAPI will still document it as part of the overall API
router.get('/', getMetrics);

// Define cache metrics route with proper OpenAPI schema
router.openapi(
  createRoute({
    method: 'get',
    path: '/cache',
    tags: ['Metrics'],
    summary: 'Get cache metrics',
    description: 'Returns metrics about the cache system',
    responses: {
      200: {
        description: 'Cache metrics retrieved successfully',
        content: {
          'application/json': {
            schema: cacheMetricsResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  getCacheMetrics
);

export default router; 