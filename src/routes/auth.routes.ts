import { OpenAPIHono } from '@hono/zod-openapi';
import { authRoutes } from '../controllers/auth.controller';
import { tenantMiddleware } from '../middlewares/tenant';

const app = new OpenAPIHono();

// Apply tenant middleware to all routes
app.use('/*', tenantMiddleware);

// Mount auth routes
app.route('/', authRoutes);

export default app; 