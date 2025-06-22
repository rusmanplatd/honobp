import { db } from '../db';
import { roles, permissions, rolePermissions, userRoles, roleInheritance, tenants } from '../db/schema';
import { eq, and, inArray, sql, isNull } from 'drizzle-orm';
import * as permissionCache from '../utils/permissionCache';
import type { Role, NewRole, Permission } from '../db/schema';
import { logger } from '../utils/observability';
import { TenantService } from './tenant.service';

const tenantService = new TenantService();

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
 * Get all roles for a specific tenant
 */
export async function getTenantRoles(tenantId: number, includeInherited = true): Promise<any[]> {
  try {
    // Get direct tenant roles
    const rolesList = await db
      .select()
      .from(roles)
      .where(eq(roles.tenantId, tenantId));
    
    // Get permissions for each role
    const rolesWithPermissions = await Promise.all(
      rolesList.map(async (role) => {
        const allPermissions = await getAllRolePermissions(role.id);
        const permissionNames = allPermissions.map(p => p.name);
        
        return {
          ...role,
          permissions: permissionNames,
        };
      })
    );
    
    // If includeInherited is true, get inherited roles from parent tenants
    if (includeInherited) {
      const tenant = await tenantService.getTenantById(tenantId);
      
      if (tenant && tenant.parentId && tenant.inheritSettings) {
        // Get parent tenant's roles
        const parentRoles = await getTenantRoles(tenant.parentId, true);
        
        // Add parent roles with a marker
        for (const parentRole of parentRoles) {
          // Check if this tenant already has a role with the same name
          const existingRole = rolesWithPermissions.find(r => r.name === parentRole.name);
          
          if (!existingRole) {
            rolesWithPermissions.push({
              ...parentRole,
              inherited: true,
              inheritedFromTenantId: tenant.parentId,
            });
          }
        }
      }
    }
    
    return rolesWithPermissions;
  } catch (error) {
    logger.error('Error getting tenant roles:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId
    });
    return [];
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
export async function getRoleByName(roleName: string, tenantId?: number): Promise<any | null> {
  try {
    // Get role
    let query = db
      .select()
      .from(roles)
      .where(eq(roles.name, roleName));
    
    // Add tenant filter if provided
    if (tenantId !== undefined) {
      query = query.where(eq(roles.tenantId, tenantId));
    }
    
    const role = await query.limit(1).then(rows => rows[0] || null);
    
    if (!role) {
      // If not found and tenantId is provided, try to find in parent tenants
      if (tenantId !== undefined) {
        const tenant = await tenantService.getTenantById(tenantId);
        
        if (tenant && tenant.parentId && tenant.inheritSettings) {
          // Try to find role in parent tenant
          return await getRoleByName(roleName, tenant.parentId);
        }
      }
      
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
      roleName,
      tenantId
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
  tenantId?: number;
}): Promise<Role | null> {
  try {
    // Check if role name is already taken in the same tenant
    const existingRole = await db
      .select()
      .from(roles)
      .where(
        and(
          eq(roles.name, roleData.name),
          roleData.tenantId ? eq(roles.tenantId, roleData.tenantId) : isNull(roles.tenantId)
        )
      )
      .limit(1);
    
    if (existingRole.length > 0) {
      throw new Error('Role name already in use for this tenant');
    }
    
    // Create role
    const newRole = await db
      .insert(roles)
      .values({
        name: roleData.name,
        description: roleData.description || null,
        tenantId: roleData.tenantId || null,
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
        // If tenantId is provided, try to get the role from the same tenant first
        let parentRole = roleData.tenantId 
          ? await getRoleByName(parentRoleName, roleData.tenantId)
          : await getRoleByName(parentRoleName);
        
        // If not found and tenantId is provided, try to find in parent tenants
        if (!parentRole && roleData.tenantId) {
          const tenant = await tenantService.getTenantById(roleData.tenantId);
          
          if (tenant && tenant.parentId && tenant.inheritSettings) {
            // Try to find role in parent tenant
            parentRole = await getRoleByName(parentRoleName, tenant.parentId);
          }
        }
        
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
      await syncRolePermissions(newRole.id, uniquePermissions, roleData.tenantId);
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
      // Check if name is already taken by another role in the same tenant
      const nameExists = await db
        .select()
        .from(roles)
        .where(
          and(
            eq(roles.name, roleData.name),
            eq(roles.id, roleId)
          )
        )
        .limit(1);
      
      if (nameExists.length === 0) {
        // Name doesn't belong to this role, check if it's used elsewhere in the same tenant
        const nameUsed = await db
          .select()
          .from(roles)
          .where(
            and(
              eq(roles.name, roleData.name),
              existingRole.tenantId ? eq(roles.tenantId, existingRole.tenantId) : isNull(roles.tenantId)
            )
          )
          .limit(1);
        
        if (nameUsed.length > 0) {
          throw new Error('Role name already in use in this tenant');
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
    
    // Handle role inheritance if provided
    if (roleData.inheritsFrom !== undefined) {
      // Clear existing inheritance
      await clearRoleInheritance(roleId);
      
      // Add new inheritance
      if (roleData.inheritsFrom.length > 0) {
        for (const parentRoleName of roleData.inheritsFrom) {
          // If role has tenantId, try to get the parent role from the same tenant first
          let parentRole = existingRole.tenantId 
            ? await getRoleByName(parentRoleName, existingRole.tenantId)
            : await getRoleByName(parentRoleName);
          
          // If not found and tenantId is provided, try to find in parent tenants
          if (!parentRole && existingRole.tenantId) {
            const tenant = await tenantService.getTenantById(existingRole.tenantId);
            
            if (tenant && tenant.parentId && tenant.inheritSettings) {
              // Try to find role in parent tenant
              parentRole = await getRoleByName(parentRoleName, tenant.parentId);
            }
          }
          
          if (parentRole) {
            // Check for circular inheritance
            const childRoles = await getRolesInheritingFrom(roleId);
            if (childRoles.some(r => r.id === parentRole.id)) {
              throw new Error(`Circular inheritance detected: ${parentRole.name} already inherits from this role`);
            }
            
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
    
    // Update permissions if provided
    if (roleData.permissions !== undefined) {
      // Remove duplicates
      const uniquePermissions = [...new Set(allPermissions)];
      
      // Sync permissions
      await syncRolePermissions(roleId, uniquePermissions, existingRole.tenantId);
      
      // Clear permission cache
      permissionCache.clearPermissionCache();
    }
    
    return updatedRole;
  } catch (error) {
    logger.error('Error updating role:', {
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
 * Count users with a specific role
 */
export async function countUsersWithRole(roleId: number): Promise<number> {
  try {
    const result = await db
      .select({ count: sql<number>`count(*)` })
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
 * Set role inheritance
 */
export async function setRoleInheritance(childRoleId: number, parentRoleId: number): Promise<boolean> {
  try {
    // Check for circular inheritance
    const parentInherits = await getInheritedRoles(parentRoleId);
    if (parentInherits.some(role => role.id === childRoleId)) {
      throw new Error('Circular inheritance detected');
    }
    
    await db.insert(roleInheritance).values({
      childRoleId,
      parentRoleId,
    });
    
    return true;
  } catch (error) {
    logger.error('Set role inheritance error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      childRoleId,
      parentRoleId
    });
    return false;
  }
}

/**
 * Clear role inheritance
 */
export async function clearRoleInheritance(roleId: number): Promise<boolean> {
  try {
    // Delete where this role is a child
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
    return false;
  }
}

/**
 * Get inherited roles
 */
export async function getInheritedRoles(roleId: number): Promise<Role[]> {
  try {
    // Get parent role IDs from the roleInheritance table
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
    
    // Recursively get inherited roles from parent roles
    const inheritedRoles = [];
    for (const parentRole of parentRoles) {
      inheritedRoles.push(parentRole);
      
      const grandparentRoles = await getInheritedRoles(parentRole.id);
      inheritedRoles.push(...grandparentRoles);
    }
    
    return inheritedRoles;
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
 * Sync role permissions
 */
export async function syncRolePermissions(roleId: number, permissionNames: string[], tenantId?: number): Promise<boolean> {
  try {
    // Delete existing permissions for the role
    await db
      .delete(rolePermissions)
      .where(eq(rolePermissions.roleId, roleId));
    
    if (permissionNames.length === 0) {
      return true;
    }
    
    // Get permission IDs
    const permissionsList = await db
      .select()
      .from(permissions)
      .where(
        and(
          inArray(permissions.name, permissionNames),
          tenantId ? eq(permissions.tenantId, tenantId) : isNull(permissions.tenantId)
        )
      );
    
    // Create new permissions if needed
    const missingPermissions = permissionNames.filter(
      name => !permissionsList.some(p => p.name === name)
    );
    
    for (const missingPermission of missingPermissions) {
      const [newPermission] = await db
        .insert(permissions)
        .values({
          name: missingPermission,
          description: `Auto-created for role ${roleId}`,
          tenantId: tenantId || null,
        })
        .returning();
      
      if (newPermission) {
        permissionsList.push(newPermission);
      }
    }
    
    // Insert new permissions for the role
    for (const permission of permissionsList) {
      await db
        .insert(rolePermissions)
        .values({
          roleId,
          permissionId: permission.id,
        });
    }
    
    // Clear permission cache
    permissionCache.clearPermissionCache();
    
    return true;
  } catch (error) {
    logger.error('Sync role permissions error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
      permissionNames
    });
    return false;
  }
}

/**
 * Get all permissions for a role (including inherited)
 */
export async function getAllRolePermissions(roleId: number): Promise<Permission[]> {
  try {
    // Get direct permissions
    const directPermissions = await db
      .select({ permission: permissions })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, roleId))
      .then(rows => rows.map(row => row.permission));
    
    // Get inherited roles
    const inheritedRoles = await getInheritedRoles(roleId);
    
    if (inheritedRoles.length === 0) {
      return directPermissions;
    }
    
    // Get permissions from inherited roles
    const inheritedPermissions = [];
    for (const inheritedRole of inheritedRoles) {
      const rolePermissions = await db
        .select({ permission: permissions })
        .from(rolePermissions)
        .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
        .where(eq(rolePermissions.roleId, inheritedRole.id))
        .then(rows => rows.map(row => row.permission));
      
      inheritedPermissions.push(...rolePermissions);
    }
    
    // Combine direct and inherited permissions, removing duplicates
    const allPermissions = [...directPermissions];
    for (const permission of inheritedPermissions) {
      if (!allPermissions.some(p => p.id === permission.id)) {
        allPermissions.push(permission);
      }
    }
    
    return allPermissions;
  } catch (error) {
    logger.error('Get all role permissions error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId
    });
    return [];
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
      inheritsFrom: template.inheritsFrom,
      tenantId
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
 * Copy roles from one tenant to another
 */
export async function copyTenantRoles(sourceTenantId: number, targetTenantId: number): Promise<boolean> {
  try {
    // Get source tenant's roles
    const sourceRoles = await getTenantRoles(sourceTenantId, false);
    
    // Create roles in target tenant
    for (const sourceRole of sourceRoles) {
      // Check if role already exists in target tenant
      const existingRole = await db
        .select()
        .from(roles)
        .where(
          and(
            eq(roles.name, sourceRole.name),
            eq(roles.tenantId, targetTenantId)
          )
        )
        .limit(1)
        .then(rows => rows[0] || null);
      
      if (!existingRole) {
        // Create new role
        await createRole({
          name: sourceRole.name,
          description: sourceRole.description,
          permissions: sourceRole.permissions,
          tenantId: targetTenantId
        });
      }
    }
    
    return true;
  } catch (error) {
    logger.error('Copy tenant roles error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      sourceTenantId,
      targetTenantId
    });
    return false;
  }
}

/**
 * Inherit roles from parent tenant
 */
export async function inheritRolesFromParentTenant(tenantId: number): Promise<boolean> {
  try {
    // Get tenant
    const tenant = await tenantService.getTenantById(tenantId);
    
    if (!tenant || !tenant.parentId || !tenant.inheritSettings) {
      return false;
    }
    
    // Get parent tenant's roles
    const parentRoles = await getTenantRoles(tenant.parentId, false);
    
    // Create or update roles in child tenant
    for (const parentRole of parentRoles) {
      // Check if role already exists in child tenant
      const existingRole = await db
        .select()
        .from(roles)
        .where(
          and(
            eq(roles.name, parentRole.name),
            eq(roles.tenantId, tenantId)
          )
        )
        .limit(1)
        .then(rows => rows[0] || null);
      
      if (!existingRole) {
        // Create new role that inherits from parent role
        await createRole({
          name: parentRole.name,
          description: `Inherited from parent tenant: ${parentRole.description || parentRole.name}`,
          permissions: parentRole.permissions,
          tenantId: tenantId
        });
      }
    }
    
    return true;
  } catch (error) {
    logger.error('Inherit roles from parent tenant error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId
    });
    return false;
  }
}

/**
 * Add a permission to a role
 */
export async function addPermissionToRole(roleId: number, permissionName: string): Promise<boolean> {
  try {
    // Check if role exists
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!role) {
      logger.error('Add permission to role error: Role not found', { roleId });
      throw new Error(`Role with ID ${roleId} not found`);
    }
    
    // Check if permission exists
    let permission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.name, permissionName))
      .limit(1)
      .then(rows => rows[0] || null);
    
    // Create permission if it doesn't exist
    if (!permission) {
      try {
        const [newPermission] = await db
          .insert(permissions)
          .values({
            name: permissionName,
            description: `Auto-created for role ${roleId}`,
            tenantId: role.tenantId,
          })
          .returning();
        
        permission = newPermission;
        logger.info('Created new permission', { permissionName, roleId });
      } catch (error) {
        logger.error('Failed to create permission', {
          error: error instanceof Error ? error.message : 'Unknown error',
          permissionName,
          roleId
        });
        throw new Error(`Failed to create permission: ${permissionName}`);
      }
    }
    
    // Check if role already has this permission
    const existingRolePermission = await db
      .select()
      .from(rolePermissions)
      .where(
        and(
          eq(rolePermissions.roleId, roleId),
          eq(rolePermissions.permissionId, permission.id)
        )
      )
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (existingRolePermission) {
      // Role already has this permission
      logger.debug('Role already has permission', { roleId, permissionName });
      return true;
    }
    
    // Add permission to role
    try {
      await db
        .insert(rolePermissions)
        .values({
          roleId,
          permissionId: permission.id,
        });
      
      // Clear permission cache
      permissionCache.clearPermissionCache();
      logger.info('Permission added to role', { roleId, permissionName });
      
      return true;
    } catch (error) {
      logger.error('Failed to add permission to role', {
        error: error instanceof Error ? error.message : 'Unknown error',
        roleId,
        permissionName
      });
      throw new Error(`Failed to add permission ${permissionName} to role ${roleId}`);
    }
  } catch (error) {
    logger.error('Add permission to role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
      permissionName
    });
    
    // Rethrow if it's our custom error, otherwise wrap it
    if (error instanceof Error && error.message.includes('Role with ID') || 
        error instanceof Error && error.message.includes('Failed to')) {
      throw error;
    }
    
    throw new Error(`Failed to add permission ${permissionName} to role ${roleId}: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Remove a permission from a role
 */
export async function removePermissionFromRole(roleId: number, permissionName: string): Promise<boolean> {
  try {
    // Check if role exists
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!role) {
      logger.error('Remove permission from role error: Role not found', { roleId });
      throw new Error(`Role with ID ${roleId} not found`);
    }
    
    // Get permission ID
    const permission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.name, permissionName))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!permission) {
      // Permission doesn't exist, so it's not assigned to the role
      logger.debug('Permission does not exist, nothing to remove', { permissionName });
      return true;
    }
    
    // Check if permission is assigned to the role
    const existingRolePermission = await db
      .select()
      .from(rolePermissions)
      .where(
        and(
          eq(rolePermissions.roleId, roleId),
          eq(rolePermissions.permissionId, permission.id)
        )
      )
      .limit(1)
      .then(rows => rows[0] || null);
      
    if (!existingRolePermission) {
      // Permission is not assigned to the role
      logger.debug('Permission not assigned to role, nothing to remove', { roleId, permissionName });
      return true;
    }
    
    // Remove permission from role
    try {
      await db
        .delete(rolePermissions)
        .where(
          and(
            eq(rolePermissions.roleId, roleId),
            eq(rolePermissions.permissionId, permission.id)
          )
        );
      
      // Clear permission cache
      permissionCache.clearPermissionCache();
      logger.info('Permission removed from role', { roleId, permissionName });
      
      return true;
    } catch (error) {
      logger.error('Failed to remove permission from role', {
        error: error instanceof Error ? error.message : 'Unknown error',
        roleId,
        permissionName
      });
      throw new Error(`Failed to remove permission ${permissionName} from role ${roleId}`);
    }
  } catch (error) {
    logger.error('Remove permission from role error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
      permissionName
    });
    
    // Rethrow if it's our custom error, otherwise wrap it
    if (error instanceof Error && error.message.includes('Role with ID') || 
        error instanceof Error && error.message.includes('Failed to')) {
      throw error;
    }
    
    throw new Error(`Failed to remove permission ${permissionName} from role ${roleId}: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
} 