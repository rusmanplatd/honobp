import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { getPrometheusMetrics } from '../controllers/metrics.controller';
import { z } from 'zod';

// Create OpenAPI app
const app = new OpenAPIHono();

// Define metrics routes
app.get('/', getPrometheusMetrics);

export default app; 