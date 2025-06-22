import { OpenAPIHono } from '@hono/zod-openapi';
import { tenantRoleTemplateRoutes } from '../controllers/tenant-role-template.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';

const router = new OpenAPIHono();

// Apply authentication middleware to all routes
router.use('/*', authMiddleware);

// Apply permission middleware to specific routes
router.use('/', permissionMiddleware('manage-tenant-templates'));

// Mount role template routes
router.route('/', tenantRoleTemplateRoutes);

export default router; 