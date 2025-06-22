import { OpenAPIHono } from '@hono/zod-openapi';
import { tenantFeatureRoutes } from '../controllers/tenant-feature.controller';
import { authMiddleware } from '../middlewares/auth';

const router = new OpenAPIHono();

// Apply auth middleware
router.use('*', authMiddleware);

// Mount tenant feature routes
router.route('/', tenantFeatureRoutes);

export default router; 