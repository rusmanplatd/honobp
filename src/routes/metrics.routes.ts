import { OpenAPIHono } from '@hono/zod-openapi';
import {  } from '../controllers/metrics.controller';';

// Create OpenAPI app
const app = new OpenAPIHono();

// Mount metrics routes
app.route('/', new OpenAPIHono()
);

export default app; 