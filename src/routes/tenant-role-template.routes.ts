import { OpenAPIHono } from '@hono/zod-openapi';
import { router } from '../controllers/tenant-role-template.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';

const router = new OpenAPIHono();

// Apply authentication middleware to all routes
router.use('/*', authMiddleware);

// Apply permission middleware to specific routes
router.use('/', permissionMiddleware('manage-tenant-templates'));

// Mount role template routes
router.route('/', router);

export default router; 