import { OpenAPIHono } from '@hono/zod-openapi';
import { profileRoutes } from '../controllers/profile.controller';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';

const app = new OpenAPIHono();

// Apply tenant middleware
app.use('/*', tenantMiddleware);

// Apply authentication middleware to all routes
app.use('/*', authMiddleware);

// Mount profile routes
app.route('/', profileRoutes);

export default app; 