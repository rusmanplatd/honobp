import { db } from '../db';
import { users, roles, permissions, rolePermissions, userRoles, userPermissions, permissionGroups, permissionGroupMappings, conditionalPermissions, permissionPolicies, rolePolicyAssignments } from '../db/schema';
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
import type { Role, Permission, ConditionalPermission } from '../db/schema';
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
 * Check if a permission name matches a pattern
 * Supports wildcards, e.g., "users.*" matches "users.create", "users.update", etc.
 */
export function permissionMatchesPattern(permissionName: string, pattern: string): boolean {
  if (pattern === '*') {
    return true; // Superadmin wildcard
  }
  
  if (pattern.endsWith('.*')) {
    const prefix = pattern.slice(0, -2);
    return permissionName.startsWith(prefix);
  }
  
  return permissionName === pattern;
}

/**
 * Check if a user has a specific permission
 */
export async function userHasPermission(
  userId: number, 
  permissionName: string, 
  tenantId?: number
): Promise<boolean> {
  try {
    // Get all permissions for the user
    const userPermissionsList = await getAllPermissionsForUser(userId, tenantId);
    
    // Check for direct match or wildcard match
    return userPermissionsList.some(
      permission => permissionMatchesPattern(permissionName, permission.name)
    );
  } catch (error) {
    logger.error('Error checking user permission:', {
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
export async function userHasAnyPermission(
  userId: number, 
  permissionNames: string[], 
  tenantId?: number
): Promise<boolean> {
  try {
    // Get all permissions for the user
    const userPermissionsList = await getAllPermissionsForUser(userId, tenantId);
    
    // Check for direct match or wildcard match for any permission
    return permissionNames.some(permissionName => 
      userPermissionsList.some(
        permission => permissionMatchesPattern(permissionName, permission.name)
      )
    );
  } catch (error) {
    logger.error('Error checking user has any permission:', {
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
export async function userHasAllPermissions(
  userId: number, 
  permissionNames: string[], 
  tenantId?: number
): Promise<boolean> {
  try {
    // Get all permissions for the user
    const userPermissionsList = await getAllPermissionsForUser(userId, tenantId);
    
    // Check for direct match or wildcard match for all permissions
    return permissionNames.every(permissionName => 
      userPermissionsList.some(
        permission => permissionMatchesPattern(permissionName, permission.name)
      )
    );
  } catch (error) {
    logger.error('Error checking user has all permissions:', {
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
 * Get all permissions for a user
 */
export async function getAllPermissionsForUser(
  userId: number, 
  tenantId?: number
): Promise<Permission[]> {
  try {
    // Get direct user permissions
    const directPermissionsList = await db
      .select({
        permission: permissions,
      })
      .from(userPermissions)
      .innerJoin(permissions, eq(userPermissions.permissionId, permissions.id))
      .where(eq(userPermissions.userId, userId));
    
    // Get permissions from roles
    const userRolesList = await db
      .select({
        roleId: userRoles.roleId,
      })
      .from(userRoles)
      .where(eq(userRoles.userId, userId));
    
    const roleIds = userRolesList.map(ur => ur.roleId);
    
    if (roleIds.length === 0) {
      return directPermissionsList.map(dp => dp.permission);
    }
    
    const rolePermissionsList = await db
      .select({
        permission: permissions,
      })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(inArray(rolePermissions.roleId, roleIds));
    
    // Combine direct permissions and role permissions
    const allPermissions = [
      ...directPermissionsList.map(dp => dp.permission),
      ...rolePermissionsList.map(rp => rp.permission),
    ];
    
    // Remove duplicates
    const uniquePermissions = allPermissions.filter(
      (permission, index, self) => 
        index === self.findIndex(p => p.id === permission.id)
    );
    
    // Get permissions from policies
    const policyPermissions = await getPermissionsFromPolicies(userId, roleIds, tenantId);
    
    // Combine all permissions
    return [...uniquePermissions, ...policyPermissions];
  } catch (error) {
    logger.error('Error getting all permissions for user:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId
    });
    return [];
  }
}

/**
 * Get permissions from policies assigned to user roles
 */
export async function getPermissionsFromPolicies(
  userId: number,
  roleIds: number[],
  tenantId?: number
): Promise<Permission[]> {
  try {
    if (roleIds.length === 0) {
      return [];
    }
    
    // Get policies assigned to the roles
    const rolePolicies = await db
      .select({
        policy: permissionPolicies,
      })
      .from(rolePolicyAssignments)
      .innerJoin(
        permissionPolicies, 
        eq(rolePolicyAssignments.policyId, permissionPolicies.id)
      )
      .where(
        and(
          inArray(rolePolicyAssignments.roleId, roleIds),
          eq(permissionPolicies.active, true),
          tenantId ? eq(permissionPolicies.tenantId, tenantId) : sql`1=1`
        )
      )
      .orderBy(permissionPolicies.priority);
    
    // Extract permissions from policies
    const policyPermissions: Permission[] = [];
    
    // Process each policy and extract permissions based on rules
    // This is a simplified implementation - in a real system, you'd evaluate
    // the policy rules against the current context
    
    for (const { policy } of rolePolicies) {
      for (const rule of policy.rules) {
        if (rule.effect === 'allow') {
          // Find or create permission based on resource and action
          const permName = `${rule.resource}.${rule.action}`;
          
          // Check if this permission already exists in the DB
          const existingPerm = await db
            .select()
            .from(permissions)
            .where(eq(permissions.name, permName))
            .limit(1)
            .then(rows => rows[0] || null);
          
          if (existingPerm) {
            policyPermissions.push(existingPerm);
          }
        }
      }
    }
    
    return policyPermissions;
  } catch (error) {
    logger.error('Error getting permissions from policies:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      roleIds,
      tenantId
    });
    return [];
  }
}

/**
 * Check if a user has a conditional permission
 */
export async function userHasConditionalPermission(
  userId: number,
  permissionName: string,
  context: Record<string, any>,
  tenantId?: number
): Promise<boolean> {
  try {
    // First check if user has direct permission
    const hasDirectPermission = await userHasPermission(userId, permissionName, tenantId);
    
    if (hasDirectPermission) {
      return true;
    }
    
    // Get user roles
    const userRolesList = await db
      .select({
        roleId: userRoles.roleId,
      })
      .from(userRoles)
      .where(eq(userRoles.userId, userId));
    
    const roleIds = userRolesList.map(ur => ur.roleId);
    
    if (roleIds.length === 0) {
      return false;
    }
    
    // Find permission ID for the given name
    const permission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.name, permissionName))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!permission) {
      return false;
    }
    
    // Get conditional permissions
    const conditionalPermsList = await db
      .select()
      .from(conditionalPermissions)
      .where(
        and(
          inArray(conditionalPermissions.roleId, roleIds),
          eq(conditionalPermissions.permissionId, permission.id)
        )
      );
    
    if (conditionalPermsList.length === 0) {
      return false;
    }
    
    // Evaluate conditions
    return conditionalPermsList.some(condPerm => 
      evaluateCondition(condPerm.condition, context)
    );
  } catch (error) {
    logger.error('Error checking conditional permission:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      permissionName,
      context,
      tenantId
    });
    return false;
  }
}

/**
 * Evaluate a condition against a context
 */
export function evaluateCondition(
  condition: ConditionalPermission['condition'],
  context: Record<string, any>
): boolean {
  try {
    // Handle different condition types
    switch (condition.type) {
      case 'equals':
        return context[condition.field as string] === condition.value;
      
      case 'notEquals':
        return context[condition.field as string] !== condition.value;
      
      case 'contains':
        return Array.isArray(context[condition.field as string]) && 
          context[condition.field as string].includes(condition.value);
      
      case 'greaterThan':
        return context[condition.field as string] > condition.value;
      
      case 'lessThan':
        return context[condition.field as string] < condition.value;
      
      case 'and':
        return (condition.conditions || []).every(subCond => 
          evaluateCondition(subCond, context)
        );
      
      case 'or':
        return (condition.conditions || []).some(subCond => 
          evaluateCondition(subCond, context)
        );
      
      case 'not':
        return !(condition.conditions || []).every(subCond => 
          evaluateCondition(subCond, context)
        );
      
      default:
        return false;
    }
  } catch (error) {
    logger.error('Error evaluating condition:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      condition,
      context
    });
    return false;
  }
}

/**
 * Create a permission policy
 */
export async function createPermissionPolicy(policyData: {
  name: string;
  description?: string;
  tenantId?: number;
  priority?: number;
  rules: Array<{
    resource: string;
    action: string;
    effect: 'allow' | 'deny';
    condition?: Record<string, any>;
  }>;
}) {
  try {
    const [policy] = await db
      .insert(permissionPolicies)
      .values({
        name: policyData.name,
        description: policyData.description,
        tenantId: policyData.tenantId,
        priority: policyData.priority || 0,
        rules: policyData.rules,
      })
      .returning();
    
    return policy;
  } catch (error) {
    logger.error('Error creating permission policy:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      policyData
    });
    throw error;
  }
}

/**
 * Assign a policy to a role
 */
export async function assignPolicyToRole(roleId: number, policyId: number) {
  try {
    await db
      .insert(rolePolicyAssignments)
      .values({
        roleId,
        policyId,
      })
      .onConflictDoNothing();
    
    return true;
  } catch (error) {
    logger.error('Error assigning policy to role:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
      policyId
    });
    return false;
  }
}

/**
 * Create a conditional permission
 */
export async function createConditionalPermission(data: {
  roleId: number;
  permissionName: string;
  condition: ConditionalPermission['condition'];
  description?: string;
}) {
  try {
    // Find permission ID for the given name
    const permission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.name, data.permissionName))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!permission) {
      throw new Error(`Permission not found: ${data.permissionName}`);
    }
    
    const [conditionalPerm] = await db
      .insert(conditionalPermissions)
      .values({
        roleId: data.roleId,
        permissionId: permission.id,
        condition: data.condition,
        description: data.description,
      })
      .returning();
    
    return conditionalPerm;
  } catch (error) {
    logger.error('Error creating conditional permission:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      data
    });
    throw error;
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