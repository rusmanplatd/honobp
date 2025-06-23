import { OpenAPIHono } from '@hono/zod-openapi';
import * as conditionalPermissionController from '../controllers/conditional-permission.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';

const router = new OpenAPIHono();

// Apply auth middleware to all routes
router.use('*', authMiddleware);

// Get all conditional permissions
router.get('/', 
  permissionMiddleware('conditional-permissions.list'), 
  conditionalPermissionController.getAllConditionalPermissions
);

// Get conditional permission by ID
router.get('/:id', 
  permissionMiddleware('conditional-permissions.view'), 
  conditionalPermissionController.getConditionalPermissionById
);

// Create conditional permission
router.post('/', 
  permissionMiddleware('conditional-permissions.create'), 
  conditionalPermissionController.createConditionalPermission
);

// Update conditional permission
router.put('/:id', 
  permissionMiddleware('conditional-permissions.update'), 
  conditionalPermissionController.updateConditionalPermission
);

// Delete conditional permission
router.delete('/:id', 
  permissionMiddleware('conditional-permissions.delete'), 
  conditionalPermissionController.deleteConditionalPermission
);

// Test conditional permission
router.post('/:id/test', 
  permissionMiddleware('conditional-permissions.test'), 
  conditionalPermissionController.testConditionalPermission
);

// Get conditional permissions by role
router.get('/role/:roleId', 
  permissionMiddleware('conditional-permissions.list'), 
  conditionalPermissionController.getConditionalPermissionsByRole
);

export default router; 