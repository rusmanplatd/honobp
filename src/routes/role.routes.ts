import { OpenAPIHono } from '@hono/zod-openapi';
import { getAllRoles, getRoleById, createRole, updateRole, deleteRole, getAllPermissions, createRoleFromTemplate, getInheritedRoles, getRolesInheritingFrom, addPermissionToRole, removePermissionFromRole, getRoleHierarchy, getRoleHierarchyDiagram, getRolesWithInheritance, bulkAddPermissionsToRole, bulkCreateRoles } from '../controllers/role.controller';';
import { authenticate } from '../middlewares/auth';
import { z } from 'zod';
import { createRoute } from '@hono/zod-openapi';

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

// Mount role routes
app.route('/', new OpenAPIHono()
  .get('/:id', getAllRoles)
  .get('/:id', getRoleById)
  .post('/', createRole)
  .put('/:id', updateRole)
  .delete('/:id', deleteRole)
  .get('/:id', getAllPermissions)
  .post('/', createRoleFromTemplate)
  .get('/:id', getInheritedRoles)
  .get('/:id', getRolesInheritingFrom)
  .get('/:id', getRoleHierarchy)
  .get('/:id', getRoleHierarchyDiagram)
  .get('/:id', getRolesWithInheritance)
);

export default app; 