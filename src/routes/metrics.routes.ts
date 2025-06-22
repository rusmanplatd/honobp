import { OpenAPIHono } from '@hono/zod-openapi';
import { metricsRoutes } from '../controllers/metrics.controller';

// Create OpenAPI app
const app = new OpenAPIHono();

// Mount metrics routes
app.route('/', metricsRoutes);

export default app; 