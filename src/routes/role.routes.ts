import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import * as roleController from '../controllers/role.controller';
import { authenticate, hasPermission } from '../middlewares/auth';

// Create router
const router = new Hono();

// Create role validation schema
const createRoleSchema = z.object({
  name: z.string().min(2).max(50),
  description: z.string().optional(),
  permissions: z.array(z.string()).optional(),
  inheritsFrom: z.array(z.string()).optional(),
});

// Update role validation schema
const updateRoleSchema = z.object({
  name: z.string().min(2).max(50).optional(),
  description: z.string().optional().nullable(),
  permissions: z.array(z.string()).optional(),
  inheritsFrom: z.array(z.string()).optional(),
});

// Create role from template validation schema
const createRoleFromTemplateSchema = z.object({
  template: z.object({
    name: z.string().min(2).max(50),
    description: z.string(),
    permissions: z.array(z.string()),
    inheritsFrom: z.array(z.string()).optional(),
  }),
  tenantId: z.number().optional(),
});

// Routes
router.use('/*', authenticate);

// Role management
router.get('/', hasPermission('roles.list'), roleController.getAllRoles);
router.get('/permissions', hasPermission('permissions.view'), roleController.getAllPermissions);
router.get('/:id', hasPermission('roles.view'), roleController.getRoleById);
router.post('/', hasPermission('roles.create'), zValidator('json', createRoleSchema), roleController.createRole);
router.put('/:id', hasPermission('roles.update'), zValidator('json', updateRoleSchema), roleController.updateRole);
router.delete('/:id', hasPermission('roles.delete'), roleController.deleteRole);

// Role template
router.post('/template', hasPermission('roles.create'), zValidator('json', createRoleFromTemplateSchema), roleController.createRoleFromTemplate);

// Role inheritance
router.get('/:id/inherited-roles', hasPermission('roles.view'), roleController.getInheritedRoles);
router.get('/:id/inheriting-roles', hasPermission('roles.view'), roleController.getRolesInheritingFrom);

// Role permissions
router.post('/:id/permissions/:permission', hasPermission('roles.update'), roleController.addPermissionToRole);
router.delete('/:id/permissions/:permission', hasPermission('roles.update'), roleController.removePermissionFromRole);

// Role hierarchy
router.get('/hierarchy', hasPermission('roles.view'), roleController.getRoleHierarchy);
router.get('/hierarchy/diagram', hasPermission('roles.view'), roleController.getRoleHierarchyDiagram);
router.get('/with-inheritance', hasPermission('roles.view'), roleController.getRolesWithInheritance);

// Bulk operations
router.post('/bulk', hasPermission('roles.create'), roleController.bulkCreateRoles);
router.post('/:id/permissions/bulk', hasPermission('roles.update'), roleController.bulkAddPermissionsToRole);

export default router; 