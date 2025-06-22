import { OpenAPIHono } from '@hono/zod-openapi';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
import { userPreferencesRoutes } from '../controllers/user-preferences.controller';

// Create router
const userPreferencesRouter = new OpenAPIHono();

// Apply auth middleware to all routes
userPreferencesRouter.use('*', authMiddleware);

// Apply tenant middleware to all routes
userPreferencesRouter.use('*', tenantMiddleware);

// Mount user preferences routes
userPreferencesRouter.route('/', userPreferencesRoutes);

export default userPreferencesRouter; 