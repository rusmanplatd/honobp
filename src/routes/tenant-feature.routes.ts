import { OpenAPIHono } from '@hono/zod-openapi';
import { tenantFeatureRoutes } from '../controllers/tenant-feature.controller';
import { authMiddleware } from '../middlewares/auth';

const app = new OpenAPIHono();

// Apply auth middleware
app.use('*', authMiddleware);

// Mount tenant feature routes
app.route('/', tenantFeatureRoutes);

export default app; 