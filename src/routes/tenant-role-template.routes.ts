import { OpenAPIHono } from '@hono/zod-openapi';
import { tenantRoleTemplateRoutes } from '../controllers/tenant-role-template.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';

const app = new OpenAPIHono();

// Apply authentication middleware to all routes
app.use('/*', authMiddleware);

// Apply permission middleware to specific routes
app.use('/', permissionMiddleware('manage-tenant-templates'));

// Mount role template routes
app.route('/', tenantRoleTemplateRoutes);

export default app; 