import { OpenAPIHono } from '@hono/zod-openapi';
import { tenantRoutes } from '../controllers/tenant.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';
import { requireActiveTenantMiddleware, trackTenantUsageMiddleware } from '../middlewares/tenant';

const app = new OpenAPIHono();

// Apply authentication middleware to all routes
app.use('/*', authMiddleware);

// Apply permission middleware to specific routes
app.use('/', permissionMiddleware('manage-tenants'));

// Apply active tenant middleware to specific endpoints
app.use('/:id/settings', requireActiveTenantMiddleware);
app.use('/:id/metadata', requireActiveTenantMiddleware);
app.use('/:id/branding', requireActiveTenantMiddleware);

// Apply usage tracking to all tenant routes
app.use('/*', trackTenantUsageMiddleware);

// Mount tenant routes
app.route('/', tenantRoutes);

export default app; 