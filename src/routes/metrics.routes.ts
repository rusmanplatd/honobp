import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { getPrometheusMetrics, getMetrics, getCacheMetrics } from '../controllers/metrics.controller';
import { z } from 'zod';

// Create OpenAPI app
const router = new OpenAPIHono();

// Define metrics routes
router.get('/', getMetrics);

// Define cache metrics route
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
            schema: z.object({
              success: z.boolean(),
              data: z.object({
                hits: z.number(),
                misses: z.number(),
                sets: z.number(),
                deletes: z.number(),
                flushes: z.number(),
                errors: z.number(),
                total: z.number(),
                hitRatio: z.number(),
              }).optional(),
              message: z.string().optional()
            })
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string()
            })
          }
        }
      }
    }
  }),
  getCacheMetrics
);

export default router; 