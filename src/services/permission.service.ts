import { db } from '../db';
import { users, roles, permissions, rolePermissions, userRoles, userPermissions, permissionGroups, permissionGroupMappings } from '../db/schema';
import { eq, and, inArray, like, or, sql } from 'drizzle-orm';
import { 
  clearPermissionCache, 
  getUserPermissionsFromCache, 
  cacheUserPermissions, 
  clearUserPermissionsCache,
  cacheUserRoles,
  fetchCachedRoles as getCachedRoles,
  clearUserRolesCache,
  hasPermissionInCache,
  cachePermissionResult,
  hasRoleInCache
} from '../utils/permissionCache';
import type { Role, Permission } from '../db/schema';
import { logger } from '../utils/observability';
import * as roleService from './role.service';

/**
 * Get all permissions for a user
 */
export async function getUserPermissions(userId: number): Promise<string[]> {
  const permissionService = new PermissionService();
  const permissions = await permissionService.getAllPermissionsForUser(userId);
  return permissions.map(permission => permission.name);
}

/**
 * Get all roles for a user
 */
export async function getUserRoles(userId: number): Promise<string[]> {
  // Check cache first
  const cachedRoles = await getCachedRoles(userId);
  if (cachedRoles) {
    return cachedRoles;
  }

  // Get user roles from database
  const roleEntries = await db
    .select({
      role: roles,
    })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, userId));

  const userRoleNames = roleEntries.map(entry => entry.role.name);
  
  // Cache the roles
  await cacheUserRoles(userId, userRoleNames);
  
  return userRoleNames;
}

/**
 * Get permission by name
 */
export async function getPermissionByName(permissionName: string, tenantId?: number): Promise<Permission | null> {
  try {
    const permission = await db
      .select()
      .from(permissions)
      .where(
        and(
          eq(permissions.name, permissionName),
          tenantId ? eq(permissions.tenantId, tenantId) : undefined
        )
      )
      .limit(1)
      .then(rows => rows[0] || null);
    
    return permission;
  } catch (error) {
    logger.error('Get permission by name error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      permissionName,
      tenantId
    });
    return null;
  }
}

/**
 * Check if a permission matches a pattern with wildcards
 * Examples:
 * - "users.create" matches "users.*"
 * - "users.profile.edit" matches "users.*" and "users.profile.*"
 * - "users.profile.edit" does NOT match "users.create.*"
 */
export function permissionMatchesPattern(permission: string, pattern: string): boolean {
  if (permission === pattern) {
    return true;
  }
  
  if (pattern.endsWith('.*')) {
    const patternBase = pattern.slice(0, -2);
    return permission.startsWith(patternBase + '.');
  }
  
  return false;
}

/**
 * Check if a user has a specific permission
 */
export async function userHasPermission(userId: number, permissionName: string, tenantId?: number): Promise<boolean> {
  try {
    // Get the permission by name
    const permission = await getPermissionByName(permissionName, tenantId);
    if (!permission) {
      return false;
    }
    
    // Check direct user permission
    const directPermission = await db
      .select()
      .from(userPermissions)
      .innerJoin(permissions, eq(userPermissions.permissionId, permissions.id))
      .where(
        and(
          eq(userPermissions.userId, userId),
          eq(permissions.name, permissionName),
          tenantId ? eq(permissions.tenantId, tenantId) : undefined
        )
      )
      .limit(1);
    
    if (directPermission.length > 0) {
      return true;
    }
    
    // Get all user permissions for wildcard matching
    const allUserPermissions = await db
      .select({ name: permissions.name })
      .from(userPermissions)
      .innerJoin(permissions, eq(userPermissions.permissionId, permissions.id))
      .where(
        and(
          eq(userPermissions.userId, userId),
          tenantId ? eq(permissions.tenantId, tenantId) : undefined
        )
      );
    
    // Check for wildcard matches in direct permissions
    for (const userPerm of allUserPermissions) {
      if (permissionMatchesPattern(permissionName, userPerm.name)) {
        return true;
      }
    }
    
    // Check role-based permission
    const rolePermission = await db
      .select()
      .from(userRoles)
      .innerJoin(rolePermissions, eq(userRoles.roleId, rolePermissions.roleId))
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(
        and(
          eq(userRoles.userId, userId),
          eq(permissions.name, permissionName),
          tenantId ? eq(permissions.tenantId, tenantId) : undefined
        )
      )
      .limit(1);
    
    if (rolePermission.length > 0) {
      return true;
    }
    
    // Get all user roles
    const userRolesList = await db
      .select({ roleId: userRoles.roleId })
      .from(userRoles)
      .where(eq(userRoles.userId, userId));
    
    if (userRolesList.length === 0) {
      return false;
    }
    
    // Get all permissions from user roles for wildcard matching
    const allRolePermissions = await db
      .select({ name: permissions.name })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(
        and(
          inArray(rolePermissions.roleId, userRolesList.map(r => r.roleId)),
          tenantId ? eq(permissions.tenantId, tenantId) : undefined
        )
      );
    
    // Check for wildcard matches in role permissions
    for (const rolePerm of allRolePermissions) {
      if (permissionMatchesPattern(permissionName, rolePerm.name)) {
        return true;
      }
    }
    
    // Check inherited role permissions
    for (const { roleId } of userRolesList) {
      const inheritedPermissions = await roleService.getAllRolePermissions(roleId);
      
      for (const inheritedPerm of inheritedPermissions) {
        if (inheritedPerm.name === permissionName || permissionMatchesPattern(permissionName, inheritedPerm.name)) {
          return true;
        }
      }
    }
    
    return false;
  } catch (error) {
    logger.error('User has permission check error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      permissionName,
      tenantId
    });
    return false;
  }
}

/**
 * Check if a user has any of the specified permissions
 */
export async function userHasAnyPermission(userId: number, permissionNames: string[], tenantId?: number): Promise<boolean> {
  try {
    for (const permissionName of permissionNames) {
      if (await userHasPermission(userId, permissionName, tenantId)) {
        return true;
      }
    }
    return false;
  } catch (error) {
    logger.error('User has any permission check error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      permissionNames,
      tenantId
    });
    return false;
  }
}

/**
 * Check if a user has all of the specified permissions
 */
export async function userHasAllPermissions(userId: number, permissionNames: string[], tenantId?: number): Promise<boolean> {
  try {
    for (const permissionName of permissionNames) {
      if (!(await userHasPermission(userId, permissionName, tenantId))) {
        return false;
      }
    }
    return true;
  } catch (error) {
    logger.error('User has all permissions check error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      permissionNames,
      tenantId
    });
    return false;
  }
}

/**
 * Check if a user has a specific role
 */
export async function hasRole(userId: number, roleName: string): Promise<boolean> {
  // Check cache first
  const cachedResult = hasRoleInCache(userId, roleName);
  if (cachedResult !== undefined) {
    return cachedResult;
  }
  
  // Get all user roles
  const userRoleNames = await getUserRoles(userId);
  
  return userRoleNames.includes(roleName);
}

/**
 * Check if a user has any of the specified roles
 */
export async function hasAnyRole(userId: number, roleNames: string[]): Promise<boolean> {
  const userRoleNames = await getUserRoles(userId);
  
  return roleNames.some(role => userRoleNames.includes(role));
}

/**
 * Clear cache for a user
 */
export function clearUserPermissionCache(userId: number): void {
  // Clear both permissions and roles caches
  clearUserPermissionsCache(userId);
  clearUserRolesCache(userId);
}

/**
 * Assign a role to a user
 */
export async function assignRoleToUser(userId: number, roleName: string): Promise<boolean> {
  try {
    // Find the role
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.name, roleName))
      .limit(1)
      .then(rows => rows[0]);
    
    if (!role) {
      return false;
    }
    
    // Check if the user already has this role
    const existingRole = await db
      .select()
      .from(userRoles)
      .where(
        and(
          eq(userRoles.userId, userId),
          eq(userRoles.roleId, role.id)
        )
      )
      .limit(1);
    
    if (existingRole.length > 0) {
      return true; // User already has this role
    }
    
    // Assign the role
    await db
      .insert(userRoles)
      .values({
        userId,
        roleId: role.id,
      });
    
    // Clear the cache for this user
    clearUserPermissionCache(userId);
    
    return true;
  } catch (error) {
    console.error('Error assigning role to user:', error);
    return false;
  }
}

/**
 * Remove a role from a user
 */
export async function removeRoleFromUser(userId: number, roleName: string): Promise<boolean> {
  try {
    // Find the role
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.name, roleName))
      .limit(1)
      .then(rows => rows[0]);
    
    if (!role) {
      return false;
    }
    
    // Remove the role
    await db
      .delete(userRoles)
      .where(
        and(
          eq(userRoles.userId, userId),
          eq(userRoles.roleId, role.id)
        )
      );
    
    // Clear the cache for this user
    clearUserPermissionCache(userId);
    
    return true;
  } catch (error) {
    console.error('Error removing role from user:', error);
    return false;
  }
}

/**
 * Sync roles for a user (remove all existing roles and assign new ones)
 */
export async function syncRoles(userId: number, roleNames: string[]): Promise<boolean> {
  try {
    // Remove all existing roles
    await db
      .delete(userRoles)
      .where(eq(userRoles.userId, userId));
    
    // Find the roles
    const foundRoles = await db
      .select()
      .from(roles)
      .where(inArray(roles.name, roleNames));
    
    if (foundRoles.length === 0) {
      return true; // No roles to assign
    }
    
    // Assign the roles
    await Promise.all(
      foundRoles.map(role => 
        db
          .insert(userRoles)
          .values({
            userId,
            roleId: role.id,
          })
      )
    );
    
    // Clear the cache for this user
    clearUserPermissionCache(userId);
    
    return true;
  } catch (error) {
    console.error('Error syncing roles for user:', error);
    return false;
  }
}

export class PermissionService {
  /**
   * Get all permissions
   */
  async getAllPermissions(tenantId?: number) {
    if (tenantId) {
      return await db.select().from(permissions).where(eq(permissions.tenantId, tenantId));
    }
    return await db.select().from(permissions);
  }

  /**
   * Get permission by ID
   */
  async getPermissionById(id: number) {
    const result = await db.select().from(permissions).where(eq(permissions.id, id));
    return result[0] || null;
  }

  /**
   * Get permission by name
   */
  async getPermissionByName(permissionName: string, tenantId?: number): Promise<Permission | null> {
    try {
      const permission = await db
        .select()
        .from(permissions)
        .where(
          and(
            eq(permissions.name, permissionName),
            tenantId ? eq(permissions.tenantId, tenantId) : undefined
          )
        )
        .limit(1)
        .then(rows => rows[0] || null);
      
      return permission;
    } catch (error) {
      logger.error('Get permission by name error:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        permissionName,
        tenantId
      });
      return null;
    }
  }

  /**
   * Create a new permission
   */
  async createPermission(name: string, description: string, tenantId?: number) {
    const result = await db.insert(permissions).values({
      name,
      description,
      tenantId,
    }).returning();
    
    // Clear permission cache since permissions have changed
    clearPermissionCache();
    
    return result[0];
  }

  /**
   * Update a permission
   */
  async updatePermission(id: number, data: { name?: string; description?: string }) {
    const result = await db.update(permissions)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(permissions.id, id))
      .returning();
    
    // Clear permission cache since permissions have changed
    clearPermissionCache();
    
    return result[0] || null;
  }

  /**
   * Delete a permission
   */
  async deletePermission(id: number) {
    const result = await db.delete(permissions)
      .where(eq(permissions.id, id))
      .returning();
    
    // Clear permission cache since permissions have changed
    clearPermissionCache();
    
    return result[0] || null;
  }

  /**
   * Check if a user has a specific permission
   */
  async hasPermission(userId: number, permissionName: string, tenantId?: number): Promise<boolean> {
    // Check cache first
    const cachedResult = hasPermissionInCache(userId, permissionName);
    if (cachedResult !== undefined) {
      return cachedResult;
    }
    
    const result = await this.userHasPermission(userId, permissionName, tenantId);
    
    // Cache the result
    await cachePermissionResult(userId, permissionName, result);
    
    return result;
  }

  /**
   * Check if a user has a specific permission (internal implementation)
   */
  async userHasPermission(userId: number, permissionName: string, tenantId?: number): Promise<boolean> {
    try {
      // Get the permission by name
      const permission = await this.getPermissionByName(permissionName, tenantId);
      if (!permission) {
        return false;
      }
      
      // Check direct user permission
      const directPermission = await db
        .select()
        .from(userPermissions)
        .innerJoin(permissions, eq(userPermissions.permissionId, permissions.id))
        .where(
          and(
            eq(userPermissions.userId, userId),
            eq(permissions.name, permissionName),
            tenantId ? eq(permissions.tenantId, tenantId) : undefined
          )
        )
        .limit(1);
      
      if (directPermission.length > 0) {
        return true;
      }
      
      // Get all user permissions for wildcard matching
      const allUserPermissions = await db
        .select({ name: permissions.name })
        .from(userPermissions)
        .innerJoin(permissions, eq(userPermissions.permissionId, permissions.id))
        .where(
          and(
            eq(userPermissions.userId, userId),
            tenantId ? eq(permissions.tenantId, tenantId) : undefined
          )
        );
      
      // Check for wildcard matches in direct permissions
      for (const userPerm of allUserPermissions) {
        if (permissionMatchesPattern(permissionName, userPerm.name)) {
          return true;
        }
      }
      
      // Check role-based permission
      const rolePermission = await db
        .select()
        .from(userRoles)
        .innerJoin(rolePermissions, eq(userRoles.roleId, rolePermissions.roleId))
        .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
        .where(
          and(
            eq(userRoles.userId, userId),
            eq(permissions.name, permissionName),
            tenantId ? eq(permissions.tenantId, tenantId) : undefined
          )
        )
        .limit(1);
      
      if (rolePermission.length > 0) {
        return true;
      }
      
      // Get all user roles
      const userRolesList = await db
        .select({ roleId: userRoles.roleId })
        .from(userRoles)
        .where(eq(userRoles.userId, userId));
      
      if (userRolesList.length === 0) {
        return false;
      }
      
      // Get all permissions from user roles for wildcard matching
      const allRolePermissions = await db
        .select({ name: permissions.name })
        .from(rolePermissions)
        .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
        .where(
          and(
            inArray(rolePermissions.roleId, userRolesList.map(r => r.roleId)),
            tenantId ? eq(permissions.tenantId, tenantId) : undefined
          )
        );
      
      // Check for wildcard matches in role permissions
      for (const rolePerm of allRolePermissions) {
        if (permissionMatchesPattern(permissionName, rolePerm.name)) {
          return true;
        }
      }
      
      // Check inherited role permissions
      for (const { roleId } of userRolesList) {
        const inheritedPermissions = await roleService.getAllRolePermissions(roleId);
        
        for (const inheritedPerm of inheritedPermissions) {
          if (inheritedPerm.name === permissionName || permissionMatchesPattern(permissionName, inheritedPerm.name)) {
            return true;
          }
        }
      }
      
      return false;
    } catch (error) {
      logger.error('User has permission check error:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        permissionName,
        tenantId
      });
      return false;
    }
  }

  /**
   * Check if a user has any of the specified permissions
   */
  async hasAnyPermission(userId: number, permissionNames: string[], tenantId?: number): Promise<boolean> {
    try {
      for (const permissionName of permissionNames) {
        if (await this.hasPermission(userId, permissionName, tenantId)) {
          return true;
        }
      }
      return false;
    } catch (error) {
      logger.error('User has any permission check error:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        permissionNames,
        tenantId
      });
      return false;
    }
  }

  /**
   * Check if a user has all of the specified permissions
   */
  async hasAllPermissions(userId: number, permissionNames: string[], tenantId?: number): Promise<boolean> {
    try {
      for (const permissionName of permissionNames) {
        if (!(await this.hasPermission(userId, permissionName, tenantId))) {
          return false;
        }
      }
      return true;
    } catch (error) {
      logger.error('User has all permissions check error:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        permissionNames,
        tenantId
      });
      return false;
    }
  }

  /**
   * Assign a permission to a role
   */
  async assignPermissionToRole(permissionId: number, roleId: number) {
    try {
      await db.insert(rolePermissions).values({
        permissionId,
        roleId,
      });
      
      // Clear permission cache since role permissions have changed
      clearPermissionCache();
      
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Remove a permission from a role
   */
  async removePermissionFromRole(permissionId: number, roleId: number) {
    const result = await db.delete(rolePermissions)
      .where(
        and(
          eq(rolePermissions.permissionId, permissionId),
          eq(rolePermissions.roleId, roleId)
        )
      );
    
    // Clear permission cache since role permissions have changed
    clearPermissionCache();
    
    return result.count > 0;
  }

  /**
   * Assign a permission directly to a user
   */
  async assignPermissionToUser(permissionId: number, userId: number) {
    try {
      await db.insert(userPermissions).values({
        permissionId,
        userId,
      });
      
      // Clear user permissions cache
      await clearUserPermissionsCache(userId);
      
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Remove a direct permission from a user
   */
  async removePermissionFromUser(permissionId: number, userId: number) {
    const result = await db.delete(userPermissions)
      .where(
        and(
          eq(userPermissions.permissionId, permissionId),
          eq(userPermissions.userId, userId)
        )
      );
    
    // Clear user permissions cache
    await clearUserPermissionsCache(userId);
    
    return result.count > 0;
  }

  /**
   * Get all permissions for a user
   */
  async getAllPermissionsForUser(userId: number, tenantId?: number): Promise<Permission[]> {
    try {
      // Get direct user permissions
      const directPermissions = await db
        .select({
          permission: permissions,
        })
        .from(userPermissions)
        .innerJoin(permissions, eq(userPermissions.permissionId, permissions.id))
        .where(
          and(
            eq(userPermissions.userId, userId),
            tenantId ? eq(permissions.tenantId, tenantId) : undefined
          )
        );
      
      // Get user roles
      const userRolesList = await db
        .select({ roleId: userRoles.roleId })
        .from(userRoles)
        .where(eq(userRoles.userId, userId));
      
      const result = directPermissions.map(r => r.permission);
      
      // Get permissions from roles
      for (const { roleId } of userRolesList) {
        const rolePermissions = await roleService.getAllRolePermissions(roleId);
        result.push(...rolePermissions);
      }
      
      // Remove duplicates by ID
      const uniquePermissions = result.filter((permission, index, self) =>
        index === self.findIndex(p => p.id === permission.id)
      );
      
      return uniquePermissions;
    } catch (error) {
      logger.error('Get all permissions for user error:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return [];
    }
  }

  /**
   * Get all permissions for a role
   */
  async getRolePermissions(roleId: number) {
    const result = await db
      .select({
        permission: permissions,
      })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, roleId));
    
    return result.map(r => r.permission);
  }

  /**
   * Sync role permissions (replace all permissions with the given list)
   */
  async syncRolePermissions(roleId: number, permissionIds: number[]) {
    // Start a transaction
    return await db.transaction(async (tx) => {
      // Delete existing permissions
      await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
      
      // Add new permissions
      if (permissionIds.length > 0) {
        await tx.insert(rolePermissions).values(
          permissionIds.map(permissionId => ({
            roleId,
            permissionId,
          }))
        );
      }
      
      return true;
    });
  }

  /**
   * Get all users with a specific permission
   */
  async getUsersWithPermission(permissionName: string, tenantId?: number) {
    const permission = await this.getPermissionByName(permissionName, tenantId);
    
    if (!permission) {
      return [];
    }
    
    // Get users with direct permission
    const directQuery = db
      .select({
        userId: userPermissions.userId,
      })
      .from(userPermissions)
      .where(eq(userPermissions.permissionId, permission.id));
    
    // Get users with role-based permission
    const roleQuery = db
      .select({
        userId: userRoles.userId,
      })
      .from(rolePermissions)
      .innerJoin(userRoles, eq(rolePermissions.roleId, userRoles.roleId))
      .where(eq(rolePermissions.permissionId, permission.id));
    
    const [directUsers, roleUsers] = await Promise.all([directQuery, roleQuery]);
    
    // Combine and deduplicate user IDs
    const allUserIds = [...directUsers, ...roleUsers].map(u => u.userId);
    const uniqueUserIds = [...new Set(allUserIds)];
    
    return uniqueUserIds;
  }
}

// Check if user has a specific permission through their roles
export async function checkUserPermission(userId: number, permissionName: string): Promise<boolean> {
  const permissionService = new PermissionService();
  return await permissionService.userHasPermission(userId, permissionName);
}

/**
 * Wrapper function to check if a user has a specific permission using the PermissionService class
 */
export async function hasPermission(userId: number, permissionName: string, tenantId?: number): Promise<boolean> {
  const permissionService = new PermissionService();
  return await permissionService.hasPermission(userId, permissionName, tenantId);
}

/**
 * Wrapper function to check if a user has any of the specified permissions using the PermissionService class
 */
export async function hasAnyPermission(userId: number, permissionNames: string[], tenantId?: number): Promise<boolean> {
  const permissionService = new PermissionService();
  return await permissionService.hasAnyPermission(userId, permissionNames, tenantId);
}

/**
 * Wrapper function to check if a user has all of the specified permissions using the PermissionService class
 */
export async function hasAllPermissions(userId: number, permissionNames: string[], tenantId?: number): Promise<boolean> {
  const permissionService = new PermissionService();
  return await permissionService.hasAllPermissions(userId, permissionNames, tenantId);
}

/**
 * Wrapper function to get all permissions for a user using the PermissionService class
 */
export async function getAllPermissionsForUser(userId: number, tenantId?: number): Promise<Permission[]> {
  const permissionService = new PermissionService();
  return await permissionService.getAllPermissionsForUser(userId, tenantId);
} 