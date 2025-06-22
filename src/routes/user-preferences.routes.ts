import { OpenAPIHono } from '@hono/zod-openapi';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
import { userPreferencesRoutes } from '../controllers/user-preferences.controller';

// Create router
const router = new OpenAPIHono();

// Apply auth middleware to all routes
router.use('*', authMiddleware);

// Apply tenant middleware to all routes
router.use('*', tenantMiddleware);

// Mount user preferences routes
router.route('/', userPreferencesRoutes);

export default router; 