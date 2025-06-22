import { db } from '../db';
import { roles, permissions, rolePermissions, userRoles, roleInheritance } from '../db/schema';
import { eq, and, inArray, sql } from 'drizzle-orm';
import * as permissionCache from '../utils/permissionCache';
import type { Role, NewRole, Permission } from '../db/schema';
import { logger } from '../utils/observability';

// Role template interface
export interface RoleTemplate {
  name: string;
  description: string;
  permissions: string[];
  inheritsFrom?: string[];
}

/**
 * Get all roles with their permissions
 */
export async function getAllRoles(): Promise<any[]> {
  try {
    // Get all roles
    const rolesList = await db.select().from(roles);
    
    // Get permissions for each role
    const rolesWithPermissions = await Promise.all(
      rolesList.map(async (role) => {
        const rolePermissionsList = await db
          .select({
            permission: permissions,
          })
          .from(rolePermissions)
          .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
          .where(eq(rolePermissions.roleId, role.id));
        
        const permissionNames = rolePermissionsList.map(rp => rp.permission.name);
        
        return {
          ...role,
          permissions: permissionNames,
        };
      })
    );
    
    return rolesWithPermissions;
  } catch (error) {
    logger.error('Error getting all roles:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw error;
  }
}

/**
 * Get role by ID with permissions
 */
export async function getRoleById(roleId: number): Promise<any | null> {
  try {
    // Get role
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!role) {
      return null;
    }
    
    // Get role permissions
    const rolePermissionsList = await db
      .select({
        permission: permissions,
      })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, role.id));
    
    const permissionNames = rolePermissionsList.map(rp => rp.permission.name);
    
    // Get inherited roles
    const inheritedRoles = await getInheritedRoles(roleId);
    
    return {
      ...role,
      permissions: permissionNames,
      inheritedRoles,
    };
  } catch (error) {
    logger.error('Error getting role by ID:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId
    });
    throw error;
  }
}

/**
 * Get role by name with permissions
 */
export async function getRoleByName(roleName: string): Promise<any | null> {
  try {
    // Get role
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.name, roleName))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!role) {
      return null;
    }
    
    // Get role permissions
    const rolePermissionsList = await db
      .select({
        permission: permissions,
      })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, role.id));
    
    const permissionNames = rolePermissionsList.map(rp => rp.permission.name);
    
    // Get inherited roles
    const inheritedRoles = await getInheritedRoles(role.id);
    
    return {
      ...role,
      permissions: permissionNames,
      inheritedRoles,
    };
  } catch (error) {
    logger.error('Error getting role by name:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleName
    });
    throw error;
  }
}

/**
 * Create a new role
 */
export async function createRole(roleData: { 
  name: string; 
  description?: string;
  permissions?: string[];
  inheritsFrom?: string[];
}): Promise<Role | null> {
  try {
    // Check if role name is already taken
    const existingRole = await db
      .select()
      .from(roles)
      .where(eq(roles.name, roleData.name))
      .limit(1);
    
    if (existingRole.length > 0) {
      throw new Error('Role name already in use');
    }
    
    // Create role
    const newRole = await db
      .insert(roles)
      .values({
        name: roleData.name,
        description: roleData.description || null,
      })
      .returning()
      .then(rows => rows[0]);
    
    if (!newRole) {
      throw new Error('Failed to create role');
    }
    
    // Collect all permissions including inherited ones
    let allPermissions: string[] = roleData.permissions || [];
    
    // Handle role inheritance
    if (roleData.inheritsFrom && roleData.inheritsFrom.length > 0) {
      for (const parentRoleName of roleData.inheritsFrom) {
        const parentRole = await getRoleByName(parentRoleName);
        if (parentRole) {
          // Add parent role ID to metadata
          await setRoleInheritance(newRole.id, parentRole.id);
          
          // Add parent permissions to this role
          if (parentRole.permissions && parentRole.permissions.length > 0) {
            allPermissions = [...allPermissions, ...parentRole.permissions];
          }
        }
      }
    }
    
    // Remove duplicates
    const uniquePermissions = [...new Set(allPermissions)];
    
    // Assign permissions
    if (uniquePermissions.length > 0) {
      await syncRolePermissions(newRole.id, uniquePermissions);
    }
    
    return newRole;
  } catch (error) {
    logger.error('Error creating role:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleName: roleData.name
    });
    throw error;
  }
}

/**
 * Update a role
 */
export async function updateRole(
  roleId: number, 
  roleData: { 
    name?: string; 
    description?: string;
    permissions?: string[];
    inheritsFrom?: string[];
  }
): Promise<Role | null> {
  try {
    // Check if role exists
    const existingRole = await getRoleById(roleId);
    if (!existingRole) {
      throw new Error('Role not found');
    }
    
    // Prepare update data
    const updateData: Partial<NewRole> = {};
    
    if (roleData.name) {
      // Check if name is already taken by another role
      const nameExists = await db
        .select()
        .from(roles)
        .where(and(eq(roles.name, roleData.name), eq(roles.id, roleId)))
        .limit(1);
      
      if (nameExists.length === 0) {
        // Name doesn't belong to this role, check if it's used elsewhere
        const nameUsed = await db
          .select()
          .from(roles)
          .where(eq(roles.name, roleData.name))
          .limit(1);
        
        if (nameUsed.length > 0) {
          throw new Error('Role name already in use');
        }
      }
      
      updateData.name = roleData.name;
    }
    
    if (roleData.description !== undefined) {
      updateData.description = roleData.description || null;
    }
    
    // Update role
    const updatedRole = await db
      .update(roles)
      .set(updateData)
      .where(eq(roles.id, roleId))
      .returning()
      .then(rows => rows[0]);
    
    if (!updatedRole) {
      throw new Error('Failed to update role');
    }
    
    // Collect all permissions including inherited ones
    let allPermissions: string[] = roleData.permissions || [];
    
    // Handle role inheritance updates if provided
    if (roleData.inheritsFrom !== undefined) {
      // Clear existing inheritance
      await clearRoleInheritance(roleId);
      
      // Set new inheritance
      if (roleData.inheritsFrom && roleData.inheritsFrom.length > 0) {
        for (const parentRoleName of roleData.inheritsFrom) {
          const parentRole = await getRoleByName(parentRoleName);
          if (parentRole) {
            // Add parent role ID to metadata
            await setRoleInheritance(roleId, parentRole.id);
            
            // Add parent permissions to this role
            if (parentRole.permissions && parentRole.permissions.length > 0) {
              allPermissions = [...allPermissions, ...parentRole.permissions];
            }
          }
        }
      }
    }
    
    // Remove duplicates
    const uniquePermissions = [...new Set(allPermissions)];
    
    // Update permissions if provided
    if (roleData.permissions !== undefined) {
      await syncRolePermissions(roleId, uniquePermissions);
      
      // Clear cache for all users with this role
      await clearCacheForRoleUsers(roleId);
    }
    
    return updatedRole;
  } catch (error) {
    logger.error('Update role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId
    });
    throw error;
  }
}

/**
 * Delete a role
 */
export async function deleteRole(roleId: number): Promise<boolean> {
  try {
    // Check if role exists
    const existingRole = await getRoleById(roleId);
    if (!existingRole) {
      throw new Error('Role not found');
    }
    
    // Check if role is in use
    const usersCount = await countUsersWithRole(roleId);
    if (usersCount > 0) {
      throw new Error(`Cannot delete role that is assigned to ${usersCount} users`);
    }
    
    // Check if role is inherited by other roles
    const inheritingRoles = await getRolesInheritingFrom(roleId);
    if (inheritingRoles.length > 0) {
      throw new Error(`Cannot delete role that is inherited by ${inheritingRoles.length} other roles`);
    }
    
    // Delete role permissions
    await db
      .delete(rolePermissions)
      .where(eq(rolePermissions.roleId, roleId));
    
    // Delete role inheritance
    await clearRoleInheritance(roleId);
    
    // Delete role
    await db
      .delete(roles)
      .where(eq(roles.id, roleId));
    
    return true;
  } catch (error) {
    logger.error('Delete role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId
    });
    throw error;
  }
}

/**
 * Sync role permissions
 */
export async function syncRolePermissions(roleId: number, permissionNames: string[]): Promise<boolean> {
  try {
    // Get permission IDs
    const permissionEntries = await db
      .select()
      .from(permissions)
      .where(inArray(permissions.name, permissionNames));
    
    const permissionIds = permissionEntries.map(p => p.id);
    
    // Delete existing role permissions
    await db
      .delete(rolePermissions)
      .where(eq(rolePermissions.roleId, roleId));
    
    // Insert new role permissions
    if (permissionIds.length > 0) {
      await db
        .insert(rolePermissions)
        .values(
          permissionIds.map(permissionId => ({
            roleId,
            permissionId,
          }))
        );
    }
    
    return true;
  } catch (error) {
    logger.error('Sync role permissions error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
      permissionCount: permissionNames.length
    });
    throw error;
  }
}

/**
 * Add permission to role
 */
export async function addPermissionToRole(roleId: number, permissionName: string): Promise<boolean> {
  try {
    // Check if role exists
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1)
      .then(rows => rows[0]);
    
    if (!role) {
      throw new Error('Role not found');
    }
    
    // Check if permission exists
    const permission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.name, permissionName))
      .limit(1)
      .then(rows => rows[0]);
    
    if (!permission) {
      throw new Error('Permission not found');
    }
    
    // Check if role already has this permission
    const existingPermission = await db
      .select()
      .from(rolePermissions)
      .where(
        and(
          eq(rolePermissions.roleId, roleId),
          eq(rolePermissions.permissionId, permission.id)
        )
      )
      .limit(1);
    
    if (existingPermission.length > 0) {
      return true; // Role already has this permission
    }
    
    // Add permission to role
    await db
      .insert(rolePermissions)
      .values({
        roleId,
        permissionId: permission.id,
      });
    
    // Clear cache for all users with this role
    await clearCacheForRoleUsers(roleId);
    
    return true;
  } catch (error) {
    logger.error('Add permission to role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
      permissionName
    });
    throw error;
  }
}

/**
 * Remove permission from role
 */
export async function removePermissionFromRole(roleId: number, permissionName: string): Promise<boolean> {
  try {
    // Check if permission exists
    const permission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.name, permissionName))
      .limit(1)
      .then(rows => rows[0]);
    
    if (!permission) {
      throw new Error('Permission not found');
    }
    
    // Delete role permission
    await db
      .delete(rolePermissions)
      .where(
        and(
          eq(rolePermissions.roleId, roleId),
          eq(rolePermissions.permissionId, permission.id)
        )
      );
    
    // Clear cache for all users with this role
    await clearCacheForRoleUsers(roleId);
    
    return true;
  } catch (error) {
    logger.error('Remove permission from role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
      permissionName
    });
    throw error;
  }
}

/**
 * Clear cache for all users with a specific role
 */
async function clearCacheForRoleUsers(roleId: number): Promise<void> {
  try {
    // Get all users with this role
    const userRoleEntries = await db
      .select({
        userId: userRoles.userId,
      })
      .from(userRoles)
      .where(eq(userRoles.roleId, roleId));
    
    // Clear cache for each user
    for (const { userId } of userRoleEntries) {
      await permissionCache.clearUserPermissionsCache(userId);
    }
  } catch (error) {
    logger.error('Clear cache for role users error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId
    });
  }
}

/**
 * Count users with a specific role
 */
export async function countUsersWithRole(roleId: number): Promise<number> {
  try {
    const result = await db
      .select({
        count: sql<number>`count(*)`,
      })
      .from(userRoles)
      .where(eq(userRoles.roleId, roleId));
    
    return result[0]?.count || 0;
  } catch (error) {
    logger.error('Count users with role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId
    });
    return 0;
  }
}

/**
 * Create role from template
 */
export async function createRoleFromTemplate(template: RoleTemplate, tenantId?: number): Promise<Role | null> {
  try {
    const roleName = tenantId ? `${template.name}-tenant-${tenantId}` : template.name;
    
    return await createRole({
      name: roleName,
      description: template.description,
      permissions: template.permissions,
      inheritsFrom: template.inheritsFrom
    });
  } catch (error) {
    logger.error('Create role from template error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      templateName: template.name,
      tenantId
    });
    throw error;
  }
}

/**
 * Set role inheritance relationship
 */
export async function setRoleInheritance(childRoleId: number, parentRoleId: number): Promise<boolean> {
  try {
    // Check for circular inheritance
    const isCircular = await wouldCreateCircularInheritance(childRoleId, parentRoleId);
    if (isCircular) {
      throw new Error('Circular role inheritance detected');
    }
    
    // Store inheritance relationship in the roleInheritance table
    try {
      await db
        .insert(roleInheritance)
        .values({
          childRoleId,
          parentRoleId,
        });
    } catch (insertError) {
      // If the relationship already exists, we can ignore the error
      // This is likely a unique constraint violation
      const exists = await db
        .select()
        .from(roleInheritance)
        .where(
          and(
            eq(roleInheritance.childRoleId, childRoleId),
            eq(roleInheritance.parentRoleId, parentRoleId)
          )
        )
        .limit(1);
      
      if (exists.length === 0) {
        throw insertError;
      }
    }
    
    return true;
  } catch (error) {
    logger.error('Set role inheritance error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      childRoleId,
      parentRoleId
    });
    throw error;
  }
}

/**
 * Clear role inheritance
 */
export async function clearRoleInheritance(roleId: number): Promise<boolean> {
  try {
    // Delete all inheritance relationships where this role is the child
    await db
      .delete(roleInheritance)
      .where(eq(roleInheritance.childRoleId, roleId));
    
    return true;
  } catch (error) {
    logger.error('Clear role inheritance error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId
    });
    throw error;
  }
}

/**
 * Get inherited roles
 */
export async function getInheritedRoles(roleId: number): Promise<Role[]> {
  try {
    // Get parent roles from the roleInheritance table
    const parentRoleIds = await db
      .select({ parentRoleId: roleInheritance.parentRoleId })
      .from(roleInheritance)
      .where(eq(roleInheritance.childRoleId, roleId));
    
    if (parentRoleIds.length === 0) {
      return [];
    }
    
    // Get the actual role objects
    const parentRoles = await db
      .select()
      .from(roles)
      .where(inArray(roles.id, parentRoleIds.map(r => r.parentRoleId)));
    
    return parentRoles;
  } catch (error) {
    logger.error('Get inherited roles error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId
    });
    return [];
  }
}

/**
 * Get roles inheriting from a specific role
 */
export async function getRolesInheritingFrom(parentRoleId: number): Promise<Role[]> {
  try {
    // Get child roles from the roleInheritance table
    const childRoleIds = await db
      .select({ childRoleId: roleInheritance.childRoleId })
      .from(roleInheritance)
      .where(eq(roleInheritance.parentRoleId, parentRoleId));
    
    if (childRoleIds.length === 0) {
      return [];
    }
    
    // Get the actual role objects
    const childRoles = await db
      .select()
      .from(roles)
      .where(inArray(roles.id, childRoleIds.map(r => r.childRoleId)));
    
    return childRoles;
  } catch (error) {
    logger.error('Get roles inheriting from error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      parentRoleId
    });
    return [];
  }
}

/**
 * Check if adding an inheritance relationship would create a circular dependency
 */
async function wouldCreateCircularInheritance(childRoleId: number, parentRoleId: number): Promise<boolean> {
  // If they're the same, it's circular
  if (childRoleId === parentRoleId) {
    return true;
  }
  
  // Check if parent inherits from child (directly or indirectly)
  const visited = new Set<number>();
  const toVisit = [parentRoleId];
  
  while (toVisit.length > 0) {
    const currentRoleId = toVisit.pop()!;
    
    if (visited.has(currentRoleId)) {
      continue;
    }
    
    visited.add(currentRoleId);
    
    // Get all roles that the current role inherits from
    const inheritedRoleIds = await db
      .select({ parentRoleId: roleInheritance.parentRoleId })
      .from(roleInheritance)
      .where(eq(roleInheritance.childRoleId, currentRoleId));
    
    // If any parent inherits from child, it would create a cycle
    if (inheritedRoleIds.some(r => r.parentRoleId === childRoleId)) {
      return true;
    }
    
    // Add parents to visit
    toVisit.push(...inheritedRoleIds.map(r => r.parentRoleId));
  }
  
  return false;
}

/**
 * Get all permissions for a role, including inherited permissions
 */
export async function getAllRolePermissions(roleId: number): Promise<Permission[]> {
  try {
    // Get direct permissions
    const directPermissions = await db
      .select({
        permission: permissions,
      })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, roleId));
    
    const result = directPermissions.map(r => r.permission);
    
    // Get inherited permissions
    const inheritedRoleIds = await db
      .select({ parentRoleId: roleInheritance.parentRoleId })
      .from(roleInheritance)
      .where(eq(roleInheritance.childRoleId, roleId));
    
    // For each inherited role, get its permissions
    for (const { parentRoleId } of inheritedRoleIds) {
      const parentPermissions = await getAllRolePermissions(parentRoleId);
      result.push(...parentPermissions);
    }
    
    // Remove duplicates by ID
    const uniquePermissions = result.filter((permission, index, self) =>
      index === self.findIndex(p => p.id === permission.id)
    );
    
    return uniquePermissions;
  } catch (error) {
    logger.error('Get all role permissions error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId
    });
    return [];
  }
} 