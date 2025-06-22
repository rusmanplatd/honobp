import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { getAllRoles, getRoleById, createRole, updateRole, deleteRole, getAllPermissions, createRoleFromTemplate, getInheritedRoles, getRolesInheritingFrom, addPermissionToRole, removePermissionFromRole, getRoleHierarchy, getRoleHierarchyDiagram, getRolesWithInheritance, bulkAddPermissionsToRole, bulkCreateRoles } from '../controllers/role.controller';
import { authenticate } from '../middlewares/auth';
import { z } from 'zod';

// Define common schemas for OpenAPI documentation
const roleSchema = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string().nullable().optional(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
  permissions: z.array(z.string()).optional(),
  inheritsFrom: z.array(z.string()).optional(),
});

const errorResponseSchema = z.object({
  message: z.string()
});

const app = new OpenAPIHono();

// Apply authentication middleware to all routes
app.use('/*', authenticate);

// Define role routes
app.get('/', getAllRoles);
app.get('/:id', getRoleById);
app.post('/', createRole);
app.put('/:id', updateRole);
app.delete('/:id', deleteRole);
app.get('/:id/permissions', getAllPermissions);
app.post('/template', createRoleFromTemplate);
app.get('/:id/inherited-roles', getInheritedRoles);
app.get('/:id/inheriting-roles', getRolesInheritingFrom);
app.post('/:id/permissions/:permissionId', addPermissionToRole);
app.delete('/:id/permissions/:permissionId', removePermissionFromRole);
app.get('/hierarchy', getRoleHierarchy);
app.get('/hierarchy/diagram', getRoleHierarchyDiagram);
app.get('/with-inheritance', getRolesWithInheritance);
app.post('/:id/permissions', bulkAddPermissionsToRole);
app.post('/bulk', bulkCreateRoles);

export default app; 