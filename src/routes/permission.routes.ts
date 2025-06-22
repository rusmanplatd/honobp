import { Hono } from 'hono';
import * as permissionController from '../controllers/permission.controller';
import { permissionMiddleware as hasPermission } from '../middlewares/permission';

const router = new Hono();

// Permission routes
router.get('/', hasPermission('permissions.view'), permissionController.getAllPermissions);
router.get('/:id', hasPermission('permissions.view'), permissionController.getPermissionById);
router.post('/', hasPermission('permissions.create'), permissionController.createPermission);
router.put('/:id', hasPermission('permissions.update'), permissionController.updatePermission);
router.delete('/:id', hasPermission('permissions.delete'), permissionController.deletePermission);

export default router; 