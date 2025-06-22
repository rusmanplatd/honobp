import { OpenAPIHono } from '@hono/zod-openapi';
import { ssoRoutes } from '../controllers/sso.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';
import { tenantMiddleware, requireTenantMiddleware } from '../middlewares/tenant';

const app = new OpenAPIHono();

// Apply tenant middleware to all routes
app.use('/*', tenantMiddleware);
app.use('/*', requireTenantMiddleware);

// Authentication endpoint doesn't need auth
app.use('/auth', async (c, next) => await next());

// Apply authentication middleware to all other routes
app.use('/*', authMiddleware);

// Apply permission middleware to management routes
app.use('/', permissionMiddleware('manage-sso'));

// Mount SSO routes
app.route('/', ssoRoutes);

export default app; 