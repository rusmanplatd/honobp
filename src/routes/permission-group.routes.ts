import { OpenAPIHono } from '@hono/zod-openapi';
import { permissionGroupRoutes } from '../controllers/permission-group.controller';
import { permissionMiddleware as hasPermission } from '../middlewares/permission';
import { authMiddleware } from '../middlewares/auth';

const router = new OpenAPIHono();

// Apply auth middleware
router.use('*', authMiddleware);

// Apply permission middleware
router.use('/*', hasPermission('permissions.view'));

// Mount permission group routes
router.route('/', permissionGroupRoutes);

export default router; 