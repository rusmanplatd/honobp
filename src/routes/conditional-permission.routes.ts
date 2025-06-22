import { Hono } from 'hono';
import * as conditionalPermissionController from '../controllers/conditional-permission.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';

const app = new Hono();

// Apply auth middleware to all routes
app.use('*', authMiddleware);

// Get all conditional permissions
app.get('/', 
  permissionMiddleware('conditional-permissions.list'), 
  conditionalPermissionController.getAllConditionalPermissions
);

// Get conditional permission by ID
app.get('/:id', 
  permissionMiddleware('conditional-permissions.view'), 
  conditionalPermissionController.getConditionalPermissionById
);

// Create conditional permission
app.post('/', 
  permissionMiddleware('conditional-permissions.create'), 
  conditionalPermissionController.createConditionalPermission
);

// Update conditional permission
app.put('/:id', 
  permissionMiddleware('conditional-permissions.update'), 
  conditionalPermissionController.updateConditionalPermission
);

// Delete conditional permission
app.delete('/:id', 
  permissionMiddleware('conditional-permissions.delete'), 
  conditionalPermissionController.deleteConditionalPermission
);

// Test conditional permission
app.post('/:id/test', 
  permissionMiddleware('conditional-permissions.test'), 
  conditionalPermissionController.testConditionalPermission
);

// Get conditional permissions by role
app.get('/role/:roleId', 
  permissionMiddleware('conditional-permissions.list'), 
  conditionalPermissionController.getConditionalPermissionsByRole
);

export default app; 