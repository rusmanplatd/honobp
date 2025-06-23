import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { db } from '../db/index';
import { roles, permissions, rolePermissions, userRoles, users, roleInheritance } from '../db/schema';
import { eq, and, ne, gte, or, isNull } from 'drizzle-orm';
import * as roleService from '../services/role.service';
import { z } from 'zod';
import { validateRequest } from '../utils/validator';
import { logger } from '../utils/observability';
import * as roleHierarchy from '../utils/roleHierarchy';
import { RoleSchema, PermissionSchema, ErrorSchema, PaginationSchema } from '../utils/openapi';
import { sql } from 'drizzle-orm';

// Define schemas for OpenAPI
export const roleSchema = RoleSchema.extend({
  permissions: z.array(z.string()).optional(),
  inheritsFrom: z.array(z.string()).optional(),
});

export const roleResponseSchema = z.object({
  success: z.boolean(),
  data: roleSchema
});

export const rolesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(roleSchema),
  pagination: PaginationSchema.optional()
});

export const permissionSchema = PermissionSchema;

// Create role validation schema
export const createRoleSchema = z.object({
  name: z.string().min(2).max(50),
  description: z.string().optional(),
  inheritsFrom: z.array(z.string()).optional(),
  permissions: z.array(z.string()).optional(),
});

// Update role validation schema
export const updateRoleSchema = z.object({
  name: z.string().min(2).max(50).optional(),
  description: z.string().optional().nullable(),
  permissions: z.array(z.string()).optional(),
  inheritsFrom: z.array(z.string()).optional(),
});

export const errorResponseSchema = ErrorSchema;

// Create OpenAPI routes - export with the correct name pattern for OpenAPI collection
// The name must match the pattern expected by collectOpenAPIRoutes: ${routeName}Routes
export async function getAllRoles(c: Context) {
  try {
    const rolesList = await roleService.getAllRoles();
    
    return c.json(rolesList);
  } catch (error) {
    logger.error('Get all roles error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get roles' });
  }
}

// Get role by ID
export async function getRoleById(c: Context) {
  try {
    const roleId = c.req.param('id');
    
    if (!roleId) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    const role = await roleService.getRoleById(roleId);
    
    if (!role) {
      throw new HTTPException(404, { message: 'Role not found' });
    }
    
    return c.json(role);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Get role by ID error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get role' });
  }
}

// Create role
export async function createRole(c: Context) {
  try {
    const { success, data, error } = await validateRequest(c, createRoleSchema);
    
    if (!success || !data) {
      return c.json({ error }, 400);
    }
    
    // Check if role name is already taken
    const existingRole = await db
      .select()
      .from(roles)
      .where(eq(roles.name, data.name))
      .limit(1);
    
    if (existingRole.length > 0) {
      throw new HTTPException(400, { message: 'Role name already exists' });
    }
    
    // Create role
    const newRole = await roleService.createRole(data);
    
    if (!newRole) {
      throw new HTTPException(500, { message: 'Failed to create role' });
    }
    
    // Get the created role with permissions and inheritance
    const roleWithDetails = await roleService.getRoleById(newRole.id);
    
    return c.json({
      message: 'Role created successfully',
      role: roleWithDetails
    }, 201);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Create role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to create role' });
  }
}

// Update role
export async function updateRole(c: Context) {
  try {
    const roleId = c.req.param('id');
    
    if (!roleId) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    const { success, data, error } = await validateRequest(c, updateRoleSchema);
    
    if (!success || !data) {
      return c.json({ error }, 400);
    }
    
    // Check if role exists
    const existingRole = await roleService.getRoleById(roleId);
    
    if (!existingRole) {
      throw new HTTPException(404, { message: 'Role not found' });
    }
    
    if (data.name) {
      // Check if name is already taken by another role
      const nameExists = await db
        .select()
        .from(roles)
        .where(and(eq(roles.name, data.name), ne(roles.id, roleId)))
        .limit(1);
      
      if (nameExists.length > 0) {
        throw new HTTPException(400, { message: 'Role name already exists' });
      }
    }
    
    // Update role - convert null to undefined for description to match the expected type
    const updateData = {
      ...data,
      description: data.description === null ? undefined : data.description
    };
    
    // Update role
    const updatedRole = await roleService.updateRole(roleId, updateData);
    
    if (!updatedRole) {
      throw new HTTPException(500, { message: 'Failed to update role' });
    }
    
    // Get the updated role with permissions and inheritance
    const roleWithDetails = await roleService.getRoleById(roleId);
    
    return c.json({
      message: 'Role updated successfully',
      role: roleWithDetails
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Update role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to update role' });
  }
}

// Delete role
export async function deleteRole(c: Context) {
  try {
    const roleId = c.req.param('id');
    
    if (!roleId) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    // Check if role exists
    const existingRole = await roleService.getRoleById(roleId);
    
    if (!existingRole) {
      throw new HTTPException(404, { message: 'Role not found' });
    }
    
    // Check if any users have this role
    const usersWithRole = await roleService.countUsersWithRole(roleId);
    
    if (usersWithRole > 0) {
      throw new HTTPException(400, { message: `Cannot delete role that is assigned to ${usersWithRole} users` });
    }
    
    // Check if any roles inherit from this role
    const inheritingRoles = await roleService.getRolesInheritingFrom(roleId);
    
    if (inheritingRoles.length > 0) {
      throw new HTTPException(400, { message: `Cannot delete role that is inherited by ${inheritingRoles.length} other roles` });
    }
    
    // Delete role
    const deleted = await roleService.deleteRole(roleId);
    
    if (!deleted) {
      throw new HTTPException(500, { message: 'Failed to delete role' });
    }
    
    return c.json({
      message: 'Role deleted successfully'
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Delete role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to delete role' });
  }
}

// Get all permissions
export async function getAllPermissions(c: Context) {
  try {
    const permissionsList = await db.select().from(permissions);
    
    return c.json(permissionsList);
  } catch (error) {
    logger.error('Get all permissions error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get permissions' });
  }
}

// Create role from template
export async function createRoleFromTemplate(c: Context) {
  try {
    const { success, data, error } = await validateRequest(c, z.object({
      templateName: z.string(),
      tenantId: z.string().optional(),
    }));
    
    if (!success || !data) {
      return c.json({ error }, 400);
    }
    
    // Create role from template
    const role = await roleService.createRoleFromTemplate({
      name: data.templateName,
      description: `Role created from template ${data.templateName}`,
      permissions: [],
    }, data.tenantId);
    
    if (!role) {
      throw new HTTPException(500, { message: 'Failed to create role from template' });
    }
    
    return c.json({
      message: 'Role created successfully',
      role
    }, 201);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Create role from template error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to create role from template' });
  }
}

// Get inherited roles
export async function getInheritedRoles(c: Context) {
  try {
    const roleId = c.req.param('id');
    
    if (!roleId) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    const inheritedRoles = await roleService.getInheritedRoles(roleId);
    
    return c.json(inheritedRoles);
  } catch (error) {
    logger.error('Get inherited roles error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get inherited roles' });
  }
}

// Get roles inheriting from this role
export async function getRolesInheritingFrom(c: Context) {
  try {
    const roleId = c.req.param('id');
    
    if (!roleId) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    const inheritingRoles = await roleService.getRolesInheritingFrom(roleId);
    
    return c.json(inheritingRoles);
  } catch (error) {
    logger.error('Get roles inheriting from error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get roles inheriting from' });
  }
}

// Add permission to role
export async function addPermissionToRole(c: Context) {
  try {
    const roleId = c.req.param('id');
    
    if (!roleId) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    const { success, data, error } = await validateRequest(c, z.object({
      permissionName: z.string(),
    }));
    
    if (!success || !data) {
      return c.json({ error }, 400);
    }
    
    // Add permission to role
    const result = await roleService.addPermissionToRole(roleId, data.permissionName);
    
    if (!result) {
      throw new HTTPException(500, { message: 'Failed to add permission to role' });
    }
    
    return c.json({
      message: 'Permission added to role successfully'
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Add permission to role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to add permission to role' });
  }
}

// Remove permission from role
export async function removePermissionFromRole(c: Context) {
  try {
    const roleId = c.req.param('id');
    
    if (!roleId) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    const { success, data, error } = await validateRequest(c, z.object({
      permissionName: z.string(),
    }));
    
    if (!success || !data) {
      return c.json({ error }, 400);
    }
    
    // Remove permission from role
    const result = await roleService.removePermissionFromRole(roleId, data.permissionName);
    
    if (!result) {
      throw new HTTPException(500, { message: 'Failed to remove permission from role' });
    }
    
    return c.json({
      message: 'Permission removed from role successfully'
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Remove permission from role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to remove permission from role' });
  }
}

// Get role hierarchy
export async function getRoleHierarchy(c: Context) {
  try {
    const hierarchy = await roleHierarchy.getRoleHierarchy();
    
    return c.json(hierarchy);
  } catch (error) {
    logger.error('Get role hierarchy error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get role hierarchy' });
  }
}

// Get role hierarchy diagram
export async function getRoleHierarchyDiagram(c: Context) {
  try {
    const diagram = await roleHierarchy.generateRoleHierarchyDiagram();
    
    return c.json({
      diagram
    });
  } catch (error) {
    logger.error('Get role hierarchy diagram error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get role hierarchy diagram' });
  }
}

// Get roles with inheritance
export async function getRolesWithInheritance(c: Context) {
  try {
    const tenantId = c.req.query('tenantId');
    
    // Get all roles
    const rolesList = tenantId 
      ? await roleService.getTenantRoles(tenantId)
      : await roleService.getAllRoles();
    
    // Get inheritance information for each role
    const rolesWithInheritance = await Promise.all(
      rolesList.map(async (role) => {
        const inheritedRoles = await roleService.getInheritedRoles(role.id);
        const inheritingRoles = await roleService.getRolesInheritingFrom(role.id);
        
        return {
          ...role,
          inheritedRoles: inheritedRoles.map(r => ({ id: r.id, name: r.name })),
          inheritingRoles: inheritingRoles.map(r => ({ id: r.id, name: r.name })),
        };
      })
    );
    
    return c.json(rolesWithInheritance);
  } catch (error) {
    logger.error('Get roles with inheritance error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get roles with inheritance' });
  }
}

// Bulk add permissions to role
export async function bulkAddPermissionsToRole(c: Context) {
  try {
    const roleId = c.req.param('id');
    
    if (!roleId) {
      throw new HTTPException(400, { message: 'Invalid role ID' });
    }
    
    const { success, data, error } = await validateRequest(c, z.object({
      permissionNames: z.array(z.string()),
    }));
    
    if (!success || !data) {
      return c.json({ error }, 400);
    }
    
    // Check if role exists
    const existingRole = await roleService.getRoleById(roleId);
    
    if (!existingRole) {
      throw new HTTPException(404, { message: 'Role not found' });
    }
    
    // Get current permissions
    const currentPermissions = await roleService.getAllRolePermissions(roleId);
    const currentPermissionNames = currentPermissions.map(p => p.name);
    
    // Filter out permissions that are already assigned
    const newPermissionNames = data.permissionNames.filter(
      name => !currentPermissionNames.includes(name)
    );
    
    if (newPermissionNames.length === 0) {
      return c.json({
        message: 'All permissions are already assigned to the role',
        added: 0
      });
    }
    
    // Add each permission
    let addedCount = 0;
    for (const permissionName of newPermissionNames) {
      try {
        const added = await roleService.addPermissionToRole(roleId, permissionName);
        if (added) {
          addedCount++;
        }
      } catch (err) {
        logger.warn(`Failed to add permission ${permissionName} to role ${roleId}`, { error: err });
      }
    }
    
    return c.json({
      message: `Added ${addedCount} permissions to the role`,
      added: addedCount
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Bulk add permissions to role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to add permissions to role' });
  }
}

// Bulk create roles
export async function bulkCreateRoles(c: Context) {
  try {
    const { success, data, error } = await validateRequest(c, z.object({
      roles: z.array(z.object({
        name: z.string().min(2).max(50),
        description: z.string().optional(),
        permissions: z.array(z.string()).optional(),
        inheritsFrom: z.array(z.string()).optional(),
      })),
      tenantId: z.string().optional(),
    }));
    
    if (!success || !data) {
      return c.json({ error }, 400);
    }
    
    // Create roles
    const createdRoles = [];
    const failedRoles = [];
    
    for (const roleData of data.roles) {
      try {
        const role = await roleService.createRole({
          ...roleData,
          tenantId: data.tenantId
        });
        
        if (role) {
          createdRoles.push(role);
        } else {
          failedRoles.push(roleData.name);
        }
      } catch (err) {
        failedRoles.push(roleData.name);
        logger.warn(`Failed to create role ${roleData.name}`, { error: err });
      }
    }
    
    return c.json({
      message: `Created ${createdRoles.length} roles, ${failedRoles.length} failed`,
      created: createdRoles,
      failed: failedRoles
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Bulk create roles error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to create roles' });
  }
}

/**
 * Get role analytics
 */
export async function getRoleAnalytics(c: Context) {
  try {
    const roleId = c.req.param('id');
    const tenantId = c.get('tenantId') as string | undefined;
    
    // Get role details
    const role = await roleService.getRoleById(roleId);
    if (!role) {
      throw new HTTPException(404, { message: 'Role not found' });
    }
    
    // Get users assigned to this role
    const usersWithRole = await db
      .select({
        user: users,
        userRole: userRoles,
      })
      .from(userRoles)
      .innerJoin(users, eq(userRoles.userId, users.id))
      .where(eq(userRoles.roleId, roleId));
    
    // Get permissions for this role
    const rolePermissionsList = await db
      .select({
        permission: permissions,
        rolePermission: rolePermissions,
      })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, roleId));
    
    // Get role inheritance info
    const inheritedRoles = await roleService.getInheritedRoles(roleId);
    const rolesInheritingFrom = await roleService.getRolesInheritingFrom(roleId);
    
    // Calculate usage statistics
    const activeUsers = usersWithRole.filter(ur => ur.user.active).length;
    const inactiveUsers = usersWithRole.filter(ur => !ur.user.active).length;
    
    // Get recent activity
    const recentAssignments = usersWithRole
      .filter(ur => ur.userRole.createdAt)
      .sort((a, b) => new Date(b.userRole.createdAt!).getTime() - new Date(a.userRole.createdAt!).getTime())
      .slice(0, 10);
    
    const analytics = {
      role: {
        id: role.id,
        name: role.name,
        description: role.description,
        tenantId: role.tenantId,
        createdAt: role.createdAt,
        updatedAt: role.updatedAt,
      },
      usage: {
        totalUsers: usersWithRole.length,
        activeUsers,
        inactiveUsers,
        utilizationRate: usersWithRole.length > 0 ? (activeUsers / usersWithRole.length) * 100 : 0,
      },
      permissions: {
        totalPermissions: rolePermissionsList.length,
        permissionsList: rolePermissionsList.map(rp => ({
          id: rp.permission.id,
          name: rp.permission.name,
          description: rp.permission.description,
          grantedAt: rp.rolePermission.createdAt,
        })),
      },
      hierarchy: {
        inheritedRoles: inheritedRoles.map(r => ({
          id: r.id,
          name: r.name,
          description: r.description,
        })),
                 childRoles: rolesInheritingFrom.map(r => ({
           id: r.id,
           name: r.name,
           description: r.description,
         })),
        hierarchyDepth: inheritedRoles.length,
      },
      recentActivity: {
        recentAssignments: recentAssignments.map(ra => ({
          userId: ra.user.id,
          userName: ra.user.name,
          userEmail: ra.user.email,
          assignedAt: ra.userRole.createdAt,
        })),
      },
    };
    
    return c.json({ analytics });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error getting role analytics:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId: c.req.param('id')
    });
    throw new HTTPException(500, { message: 'Failed to get role analytics' });
  }
}

/**
 * Get role hierarchy visualization data
 */
export async function getRoleHierarchyVisualization(c: Context) {
  try {
    const tenantId = c.get('tenantId') as string;
    
    if (!tenantId) {
      throw new HTTPException(400, { message: 'Tenant ID is required' });
    }
    
    // Get all roles for the tenant
    const tenantRoles = await roleService.getTenantRoles(tenantId);
    
    // Get all role inheritance relationships
    const inheritanceRelations = await db
      .select({
        parentRole: {
          id: roles.id,
          name: roles.name,
        },
        childRole: {
          id: sql<string>`child_role.id`,
          name: sql<string>`child_role.name`,
        },
        inheritance: roleInheritance,
      })
      .from(roleInheritance)
      .innerJoin(roles, eq(roleInheritance.parentRoleId, roles.id))
      .innerJoin(
        sql`${roles} as child_role`,
        sql`${roleInheritance.childRoleId} = child_role.id`
      )
      .where(eq(roles.tenantId, tenantId));
    
    // Build hierarchy tree
    const nodes = tenantRoles.map(role => ({
      id: role.id,
      name: role.name,
      description: role.description,
      permissionCount: role.permissions.length,
      userCount: 0, // Would need to calculate this
      level: 0, // Will be calculated
      children: [] as string[],
      parents: [] as string[],
    }));
    
    // Add relationships
    inheritanceRelations.forEach(relation => {
      const parentNode = nodes.find(n => n.id === relation.parentRole.id);
      const childNode = nodes.find(n => n.id === relation.childRole.id);
      
      if (parentNode && childNode) {
        parentNode.children.push(childNode.id);
        childNode.parents.push(parentNode.id);
      }
    });
    
    // Calculate levels (depth from root)
    const calculateLevels = (nodeId: string, visited = new Set<string>(), level = 0): number => {
      if (visited.has(nodeId)) return level; // Prevent infinite loops
      visited.add(nodeId);
      
      const node = nodes.find(n => n.id === nodeId);
      if (!node) return level;
      
      if (node.parents.length === 0) {
        node.level = level;
        return level;
      }
      
      const parentLevels = node.parents.map(parentId => 
        calculateLevels(parentId, new Set(visited), level)
      );
      
      node.level = Math.max(...parentLevels) + 1;
      return node.level;
    };
    
    // Calculate levels for all nodes
    nodes.forEach(node => {
      if (node.level === 0) {
        calculateLevels(node.id);
      }
    });
    
    // Prepare visualization data
    const visualization = {
      nodes,
      edges: inheritanceRelations.map(relation => ({
        from: relation.parentRole.id,
        to: relation.childRole.id,
        type: 'inheritance',
        createdAt: relation.inheritance.createdAt,
      })),
      statistics: {
        totalRoles: nodes.length,
        rootRoles: nodes.filter(n => n.parents.length === 0).length,
        leafRoles: nodes.filter(n => n.children.length === 0).length,
        maxDepth: Math.max(...nodes.map(n => n.level)),
        inheritanceRelations: inheritanceRelations.length,
      },
    };
    
    return c.json({ visualization });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error getting role hierarchy visualization:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.get('tenantId')
    });
    throw new HTTPException(500, { message: 'Failed to get role hierarchy visualization' });
  }
}

/**
 * Analyze permission coverage across roles
 */
export async function analyzePermissionCoverage(c: Context) {
  try {
    const tenantId = c.get('tenantId') as string;
    
    if (!tenantId) {
      throw new HTTPException(400, { message: 'Tenant ID is required' });
    }
    
    // Get all permissions for the tenant
    const tenantPermissions = await db
      .select()
      .from(permissions)
      .where(or(
        eq(permissions.tenantId, tenantId),
        isNull(permissions.tenantId) // Global permissions
      ));
    
    // Get all role-permission assignments
    const rolePermissionAssignments = await db
      .select({
        role: roles,
        permission: permissions,
        rolePermission: rolePermissions,
      })
      .from(rolePermissions)
      .innerJoin(roles, eq(rolePermissions.roleId, roles.id))
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(roles.tenantId, tenantId));
    
    // Analyze coverage
    const permissionCoverage = tenantPermissions.map(permission => {
      const rolesWithPermission = rolePermissionAssignments
        .filter(rpa => rpa.permission.id === permission.id)
        .map(rpa => ({
          roleId: rpa.role.id,
          roleName: rpa.role.name,
          grantedAt: rpa.rolePermission.createdAt,
        }));
      
      return {
        permission: {
          id: permission.id,
          name: permission.name,
          description: permission.description,
          isGlobal: !permission.tenantId,
        },
        coverage: {
          roleCount: rolesWithPermission.length,
          roles: rolesWithPermission,
          isOrphaned: rolesWithPermission.length === 0,
          isOverused: rolesWithPermission.length > 5, // Arbitrary threshold
        },
      };
    });
    
    // Role analysis
    const roleAnalysis = await Promise.all(
      (await roleService.getTenantRoles(tenantId)).map(async (role) => {
        const rolePermissions = rolePermissionAssignments
          .filter(rpa => rpa.role.id === role.id)
          .map(rpa => rpa.permission);
        
        return {
          role: {
            id: role.id,
            name: role.name,
            description: role.description,
          },
          permissions: {
            count: rolePermissions.length,
            list: rolePermissions.map(p => ({
              id: p.id,
              name: p.name,
              description: p.description,
            })),
          },
          analysis: {
            isOverpowered: rolePermissions.length > 20, // Arbitrary threshold
            isUnderpowered: rolePermissions.length < 3, // Arbitrary threshold
            hasGlobalPermissions: rolePermissions.some(p => !p.tenantId),
          },
        };
      })
    );
    
    // Summary statistics
    const summary = {
      totalPermissions: tenantPermissions.length,
      orphanedPermissions: permissionCoverage.filter(pc => pc.coverage.isOrphaned).length,
      overusedPermissions: permissionCoverage.filter(pc => pc.coverage.isOverused).length,
      totalRoles: roleAnalysis.length,
      overpoweredRoles: roleAnalysis.filter(ra => ra.analysis.isOverpowered).length,
      underpoweredRoles: roleAnalysis.filter(ra => ra.analysis.isUnderpowered).length,
      averagePermissionsPerRole: roleAnalysis.length > 0 
        ? roleAnalysis.reduce((sum, ra) => sum + ra.permissions.count, 0) / roleAnalysis.length 
        : 0,
      coveragePercentage: tenantPermissions.length > 0
        ? ((tenantPermissions.length - permissionCoverage.filter(pc => pc.coverage.isOrphaned).length) / tenantPermissions.length) * 100
        : 0,
    };
    
    const analysis = {
      summary,
      permissionCoverage,
      roleAnalysis,
      recommendations: generatePermissionRecommendations(summary, permissionCoverage, roleAnalysis),
    };
    
    return c.json({ analysis });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error analyzing permission coverage:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: c.get('tenantId')
    });
    throw new HTTPException(500, { message: 'Failed to analyze permission coverage' });
  }
}

/**
 * Generate recommendations based on permission analysis
 */
function generatePermissionRecommendations(
  summary: any,
  permissionCoverage: any[],
  roleAnalysis: any[]
): string[] {
  const recommendations: string[] = [];
  
  if (summary.orphanedPermissions > 0) {
    recommendations.push(
      `Consider removing or assigning ${summary.orphanedPermissions} orphaned permissions that are not assigned to any role.`
    );
  }
  
  if (summary.overpoweredRoles > 0) {
    recommendations.push(
      `Review ${summary.overpoweredRoles} roles that may have too many permissions and consider splitting them into more specific roles.`
    );
  }
  
  if (summary.underpoweredRoles > 0) {
    recommendations.push(
      `Evaluate ${summary.underpoweredRoles} roles that have very few permissions to ensure they provide adequate access.`
    );
  }
  
  if (summary.coveragePercentage < 80) {
    recommendations.push(
      `Permission coverage is ${summary.coveragePercentage.toFixed(1)}%. Consider reviewing unassigned permissions.`
    );
  }
  
  const overusedPermissions = permissionCoverage.filter(pc => pc.coverage.isOverused);
  if (overusedPermissions.length > 0) {
    recommendations.push(
      `${overusedPermissions.length} permissions are assigned to many roles. Consider if they should be global or if role consolidation is needed.`
    );
  }
  
  return recommendations;
} 