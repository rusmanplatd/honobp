import { OpenAPIHono } from '@hono/zod-openapi';
import * as permissionPolicyController from '../controllers/permission-policy.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';

const router = new OpenAPIHono();

// Apply auth middleware to all routes
router.use('*', authMiddleware);

// Get all policies
router.get('/', 
  permissionMiddleware('policies.list'), 
  permissionPolicyController.getAllPolicies
);

// Get policy by ID
router.get('/:id', 
  permissionMiddleware('policies.view'), 
  permissionPolicyController.getPolicyById
);

// Create policy
router.post('/', 
  permissionMiddleware('policies.create'), 
  permissionPolicyController.createPolicy
);

// Update policy
router.put('/:id', 
  permissionMiddleware('policies.update'), 
  permissionPolicyController.updatePolicy
);

// Delete policy
router.delete('/:id', 
  permissionMiddleware('policies.delete'), 
  permissionPolicyController.deletePolicy
);

// Assign policy to role
router.post('/assign', 
  permissionMiddleware('policies.assign'), 
  permissionPolicyController.assignPolicyToRole
);

// Remove policy from role
router.post('/remove', 
  permissionMiddleware('policies.remove'), 
  permissionPolicyController.removePolicyFromRole
);

// Get policies by role ID
router.get('/role/:roleId', 
  permissionMiddleware('policies.list'), 
  permissionPolicyController.getPoliciesByRoleId
);

export default router; 