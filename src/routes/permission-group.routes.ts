import { Hono } from 'hono';
import * as permissionGroupController from '../controllers/permission-group.controller';
import { permissionMiddleware as hasPermission } from '../middlewares/permission';

const router = new Hono();

// Permission group routes
router.get('/', hasPermission('permissions.view'), permissionGroupController.getAllPermissionGroups);
router.get('/:id', hasPermission('permissions.view'), permissionGroupController.getPermissionGroupById);
router.post('/', hasPermission('permissions.create'), permissionGroupController.createPermissionGroup);
router.put('/:id', hasPermission('permissions.update'), permissionGroupController.updatePermissionGroup);
router.delete('/:id', hasPermission('permissions.delete'), permissionGroupController.deletePermissionGroup);

export default router; 