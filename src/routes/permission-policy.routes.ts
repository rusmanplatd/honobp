import { Hono } from 'hono';
import * as permissionPolicyController from '../controllers/permission-policy.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';

const app = new Hono();

// Apply auth middleware to all routes
app.use('*', authMiddleware);

// Get all policies
app.get('/', 
  permissionMiddleware('policies.list'), 
  permissionPolicyController.getAllPolicies
);

// Get policy by ID
app.get('/:id', 
  permissionMiddleware('policies.view'), 
  permissionPolicyController.getPolicyById
);

// Create policy
app.post('/', 
  permissionMiddleware('policies.create'), 
  permissionPolicyController.createPolicy
);

// Update policy
app.put('/:id', 
  permissionMiddleware('policies.update'), 
  permissionPolicyController.updatePolicy
);

// Delete policy
app.delete('/:id', 
  permissionMiddleware('policies.delete'), 
  permissionPolicyController.deletePolicy
);

// Assign policy to role
app.post('/assign', 
  permissionMiddleware('policies.assign'), 
  permissionPolicyController.assignPolicyToRole
);

// Remove policy from role
app.post('/remove', 
  permissionMiddleware('policies.remove'), 
  permissionPolicyController.removePolicyFromRole
);

// Get policies by role ID
app.get('/role/:roleId', 
  permissionMiddleware('policies.list'), 
  permissionPolicyController.getPoliciesByRoleId
);

export default app; 