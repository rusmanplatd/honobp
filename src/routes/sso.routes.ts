import { OpenAPIHono } from '@hono/zod-openapi';
import { ssoRoutes } from '../controllers/sso.controller';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
import { permissionMiddleware } from '../middlewares/permission';

const app = new OpenAPIHono();

// Apply tenant middleware
app.use('/*', tenantMiddleware);

// Apply authentication middleware to most routes except public endpoints
app.use('/providers/*', authMiddleware);
app.use('/providers', authMiddleware);

// Apply permission middleware for provider management
app.use('/providers/*', permissionMiddleware('manage-sso-providers'));
app.use('/providers', permissionMiddleware('manage-sso-providers'));

// Mount SSO routes
app.route('/', ssoRoutes);

export default app; 