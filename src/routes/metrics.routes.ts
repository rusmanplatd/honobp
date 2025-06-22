import { Hono } from 'hono';
import { getPrometheusMetrics } from '../controllers/metrics.controller';
import { createOpenAPIApp, createOpenAPIRoute } from '../utils/openapi';
import { z } from 'zod';

// Create OpenAPI app
const openAPIApp = createOpenAPIApp();

// Define routes with OpenAPI schema
openAPIApp.openapi(
  createOpenAPIRoute('get', '/metrics', {
    tags: ['metrics', 'observability'],
    summary: 'Get Prometheus metrics',
    description: 'Returns application metrics in Prometheus format',
    responses: {
      '200': {
        description: 'Metrics in Prometheus format',
        content: {
          'text/plain': {
            schema: z.string().describe('Prometheus-formatted metrics'),
          },
        },
      },
      '404': {
        description: 'Metrics are disabled',
        content: {
          'text/plain': {
            schema: z.string().describe('Error message'),
          },
        },
      },
    },
  }), getPrometheusMetrics
);

// Create regular Hono app
const app = new Hono();

// Prometheus metrics endpoint
app.get('/metrics', getPrometheusMetrics);

// Add OpenAPI routes
app.route('/', openAPIApp);

export default app; 