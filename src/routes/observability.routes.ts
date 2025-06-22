import { OpenAPIHono } from '@hono/zod-openapi';
import { getTracingConfig } from '../controllers/observability.controller';';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';

// Create OpenAPI app
const app = new OpenAPIHono();

// Apply auth middleware to all routes
app.use('*', authMiddleware);

// Apply permission middleware
app.use('/status', permissionMiddleware('observability:read'));
app.use('/traces', permissionMiddleware('traces:read'));
app.use('/metrics', permissionMiddleware('metrics:read'));
app.use('/rate-limits/*', permissionMiddleware('rate-limits:read'));

// Mount observability routes
app.route('/', controllerRoutes);

// Define routes
const observabilityRoutes = new OpenAPIHono()
  .get('/:id', getTracingConfig)
;

// Mount routes
app.route('/', observabilityRoutes);

export default app; 