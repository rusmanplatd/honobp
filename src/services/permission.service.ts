import { db } from "../db";
import {
  users,
  roles,
  permissions,
  rolePermissions,
  userRoles,
  userPermissions,
} from "../db/schema";
import { eq, and, inArray, like, or, sql, desc, isNull } from "drizzle-orm";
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
  hasRoleInCache,
} from "../utils/permissionCache";
import type { Role, Permission, User } from "../db/schema";
import { logger } from "../utils/observability";
import * as roleService from "./role.service";

/**
 * Get all permissions for a user (from roles and direct assignments)
 */
export async function getUserPermissions(userId: string): Promise<string[]> {
  const permissionService = new PermissionService();
  const permissions = await permissionService.getAllPermissionsForUser(userId);
  return permissions.map((permission) => permission.name);
}

/**
 * Get all roles for a user
 */
export async function getUserRoles(userId: string): Promise<string[]> {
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

  const userRoleNames = roleEntries.map((entry) => entry.role.name);

  // Cache the roles
  await cacheUserRoles(userId, userRoleNames);

  return userRoleNames;
}

/**
 * Get permission by name
 */
export async function getPermissionByName(
  permissionName: string,
  tenantId?: string,
): Promise<Permission | null> {
  try {
    let whereConditions = [eq(permissions.name, permissionName)];

    if (tenantId !== undefined) {
      if (tenantId) {
        whereConditions.push(eq(permissions.tenantId, tenantId));
      } else {
        whereConditions.push(isNull(permissions.tenantId));
      }
    }

    const permission = await db
      .select()
      .from(permissions)
      .where(and(...whereConditions))
      .limit(1)
      .then((rows) => rows[0] || null);

    return permission;
  } catch (error) {
    logger.error("Get permission by name error:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      permissionName,
      tenantId,
    });
    return null;
  }
}

/**
 * Check if a user has a specific permission
 */
export async function userHasPermission(
  userId: string,
  permissionName: string,
  tenantId?: string,
): Promise<boolean> {
  try {
    const permissionService = new PermissionService();
    return await permissionService.hasPermission(
      userId,
      permissionName,
      tenantId,
    );
  } catch (error) {
    logger.error("Error checking user permission:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      permissionName,
      tenantId,
    });
    return false;
  }
}

/**
 * Check if a user has any of the specified permissions
 */
export async function userHasAnyPermission(
  userId: string,
  permissionNames: string[],
  tenantId?: string,
): Promise<boolean> {
  try {
    const permissionService = new PermissionService();
    return await permissionService.hasAnyPermission(
      userId,
      permissionNames,
      tenantId,
    );
  } catch (error) {
    logger.error("Error checking user has any permission:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      permissionNames,
      tenantId,
    });
    return false;
  }
}

/**
 * Check if a user has all of the specified permissions
 */
export async function userHasAllPermissions(
  userId: string,
  permissionNames: string[],
  tenantId?: string,
): Promise<boolean> {
  try {
    const permissionService = new PermissionService();
    return await permissionService.hasAllPermissions(
      userId,
      permissionNames,
      tenantId,
    );
  } catch (error) {
    logger.error("Error checking user has all permissions:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      permissionNames,
      tenantId,
    });
    return false;
  }
}

/**
 * Get all permissions for a user (from roles and direct assignments)
 */
export async function getAllPermissionsForUser(
  userId: string,
  tenantId?: string,
): Promise<Permission[]> {
  const permissionService = new PermissionService();
  return await permissionService.getAllPermissionsForUser(userId, tenantId);
}

/**
 * Simplified Permission Service class following Spatie approach
 */
export class PermissionService {
  /**
   * Get all permissions for a tenant
   */
  async getAllPermissions(tenantId?: string): Promise<Permission[]> {
    try {
      let whereConditions = [];

      if (tenantId !== undefined) {
        if (tenantId) {
          whereConditions.push(eq(permissions.tenantId, tenantId));
        } else {
          whereConditions.push(isNull(permissions.tenantId));
        }
      }

      const result = await db
        .select()
        .from(permissions)
        .where(whereConditions.length > 0 ? and(...whereConditions) : undefined)
        .orderBy(permissions.name);

      return result;
    } catch (error) {
      logger.error("Error getting all permissions:", error);
      return [];
    }
  }

  /**
   * Get permission by ID
   */
  async getPermissionById(id: string): Promise<Permission | null> {
    try {
      const permission = await db
        .select()
        .from(permissions)
        .where(eq(permissions.id, id))
        .limit(1)
        .then((rows) => rows[0] || null);

      return permission;
    } catch (error) {
      logger.error("Error getting permission by ID:", error);
      return null;
    }
  }

  /**
   * Get permission by name
   */
  async getPermissionByName(
    permissionName: string,
    tenantId?: string,
  ): Promise<Permission | null> {
    return await getPermissionByName(permissionName, tenantId);
  }

  /**
   * Create a new permission
   */
  async createPermission(
    name: string,
    description: string,
    tenantId?: string,
  ): Promise<Permission | null> {
    try {
      const permission = await db
        .insert(permissions)
        .values({
          name,
          description,
          tenantId: tenantId || null,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning()
        .then((rows) => rows[0] || null);

      // Clear permission cache
      clearPermissionCache();

      return permission;
    } catch (error) {
      logger.error("Error creating permission:", error);
      return null;
    }
  }

  /**
   * Update permission
   */
  async updatePermission(
    id: string,
    data: { name?: string; description?: string },
  ): Promise<Permission | null> {
    try {
      const permission = await db
        .update(permissions)
        .set({
          ...data,
          updatedAt: new Date(),
        })
        .where(eq(permissions.id, id))
        .returning()
        .then((rows) => rows[0] || null);

      // Clear permission cache
      clearPermissionCache();

      return permission;
    } catch (error) {
      logger.error("Error updating permission:", error);
      return null;
    }
  }

  /**
   * Delete permission
   */
  async deletePermission(id: string): Promise<boolean> {
    try {
      await db.delete(permissions).where(eq(permissions.id, id));

      // Clear permission cache
      clearPermissionCache();

      return true;
    } catch (error) {
      logger.error("Error deleting permission:", error);
      return false;
    }
  }

  /**
   * Check if user has permission (via roles or direct assignment)
   */
  async hasPermission(
    userId: string,
    permissionName: string,
    tenantId?: string,
  ): Promise<boolean> {
    try {
      // Check cache first
      const cacheKey = `${userId}:${permissionName}:${tenantId || "global"}`;
      const cachedResult = await hasPermissionInCache(cacheKey);
      if (cachedResult !== null) {
        return cachedResult;
      }

      // Get user's permissions (from roles and direct assignments)
      const userPermissions = await this.getAllPermissionsForUser(
        userId,
        tenantId,
      );
      const hasPermission = userPermissions.some(
        (p) => p.name === permissionName,
      );

      // Cache the result
      await cachePermissionResult(cacheKey, hasPermission);

      return hasPermission;
    } catch (error) {
      logger.error("Error checking permission:", {
        error: error instanceof Error ? error.message : "Unknown error",
        userId,
        permissionName,
        tenantId,
      });
      return false;
    }
  }

  /**
   * Check if user has any of the specified permissions
   */
  async hasAnyPermission(
    userId: string,
    permissionNames: string[],
    tenantId?: string,
  ): Promise<boolean> {
    try {
      for (const permissionName of permissionNames) {
        if (await this.hasPermission(userId, permissionName, tenantId)) {
          return true;
        }
      }
      return false;
    } catch (error) {
      logger.error("Error checking any permission:", error);
      return false;
    }
  }

  /**
   * Check if user has all of the specified permissions
   */
  async hasAllPermissions(
    userId: string,
    permissionNames: string[],
    tenantId?: string,
  ): Promise<boolean> {
    try {
      for (const permissionName of permissionNames) {
        if (!(await this.hasPermission(userId, permissionName, tenantId))) {
          return false;
        }
      }
      return true;
    } catch (error) {
      logger.error("Error checking all permissions:", error);
      return false;
    }
  }

  /**
   * Assign permission to role
   */
  async assignPermissionToRole(
    permissionId: string,
    roleId: string,
  ): Promise<boolean> {
    try {
      await db.insert(rolePermissions).values({
        permissionId,
        roleId,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      // Clear permission cache since role permissions have changed
      clearPermissionCache();

      return true;
    } catch (error) {
      logger.error("Error assigning permission to role:", error);
      return false;
    }
  }

  /**
   * Remove permission from role
   */
  async removePermissionFromRole(
    permissionId: string,
    roleId: string,
  ): Promise<boolean> {
    try {
      await db
        .delete(rolePermissions)
        .where(
          and(
            eq(rolePermissions.permissionId, permissionId),
            eq(rolePermissions.roleId, roleId),
          ),
        );

      // Clear permission cache since role permissions have changed
      clearPermissionCache();

      return true;
    } catch (error) {
      logger.error("Error removing permission from role:", error);
      return false;
    }
  }

  /**
   * Assign permission directly to user
   */
  async assignPermissionToUser(
    permissionId: string,
    userId: string,
  ): Promise<boolean> {
    try {
      await db.insert(userPermissions).values({
        permissionId,
        userId,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      // Clear permission cache since user permissions have changed
      clearUserPermissionsCache(userId);

      return true;
    } catch (error) {
      logger.error("Error assigning permission to user:", error);
      return false;
    }
  }

  /**
   * Remove permission from user
   */
  async removePermissionFromUser(
    permissionId: string,
    userId: string,
  ): Promise<boolean> {
    try {
      await db
        .delete(userPermissions)
        .where(
          and(
            eq(userPermissions.permissionId, permissionId),
            eq(userPermissions.userId, userId),
          ),
        );

      // Clear permission cache since user permissions have changed
      clearUserPermissionsCache(userId);

      return true;
    } catch (error) {
      logger.error("Error removing permission from user:", error);
      return false;
    }
  }

  /**
   * Get all permissions for a user (from roles and direct assignments)
   */
  async getAllPermissionsForUser(
    userId: string,
    tenantId?: string,
  ): Promise<Permission[]> {
    try {
      // Check cache first
      const cachedPermissions = await getUserPermissionsFromCache(userId);
      if (cachedPermissions) {
        return cachedPermissions;
      }

      // Get permissions from roles
      const rolePermissionsQuery = db
        .select({
          permission: permissions,
        })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .innerJoin(rolePermissions, eq(roles.id, rolePermissions.roleId))
        .innerJoin(
          permissions,
          eq(rolePermissions.permissionId, permissions.id),
        )
        .where(eq(userRoles.userId, userId));

      // Get direct permissions
      const directPermissionsQuery = db
        .select({
          permission: permissions,
        })
        .from(userPermissions)
        .innerJoin(
          permissions,
          eq(userPermissions.permissionId, permissions.id),
        )
        .where(eq(userPermissions.userId, userId));

      const [rolePermissionsResult, directPermissionsResult] =
        await Promise.all([rolePermissionsQuery, directPermissionsQuery]);

      // Combine and deduplicate permissions
      const allPermissions = new Map<string, Permission>();

      // Add role permissions
      rolePermissionsResult.forEach(({ permission }) => {
        allPermissions.set(permission.id, permission);
      });

      // Add direct permissions
      directPermissionsResult.forEach(({ permission }) => {
        allPermissions.set(permission.id, permission);
      });

      const permissions_list = Array.from(allPermissions.values());

      // Cache the permissions
      await cacheUserPermissions(userId, permissions_list);

      return permissions_list;
    } catch (error) {
      logger.error("Error getting all permissions for user:", {
        error: error instanceof Error ? error.message : "Unknown error",
        userId,
        tenantId,
      });
      return [];
    }
  }

  /**
   * Get all permissions for a role
   */
  async getRolePermissions(roleId: string): Promise<Permission[]> {
    try {
      const result = await db
        .select({
          permission: permissions,
        })
        .from(rolePermissions)
        .innerJoin(
          permissions,
          eq(rolePermissions.permissionId, permissions.id),
        )
        .where(eq(rolePermissions.roleId, roleId));

      return result.map((r) => r.permission);
    } catch (error) {
      logger.error("Error getting role permissions:", error);
      return [];
    }
  }

  /**
   * Get users with a specific permission
   */
  async getUsersWithPermission(
    permissionName: string,
    tenantId?: string,
  ): Promise<User[]> {
    try {
      // Get permission first
      const permission = await this.getPermissionByName(
        permissionName,
        tenantId,
      );
      if (!permission) {
        return [];
      }

      // Get users with this permission via roles
      const usersViaRoles = await db
        .select({
          user: users,
        })
        .from(userRoles)
        .innerJoin(users, eq(userRoles.userId, users.id))
        .innerJoin(
          rolePermissions,
          eq(userRoles.roleId, rolePermissions.roleId),
        )
        .where(eq(rolePermissions.permissionId, permission.id));

      // Get users with direct permission assignment
      const usersViaDirect = await db
        .select({
          user: users,
        })
        .from(userPermissions)
        .innerJoin(users, eq(userPermissions.userId, users.id))
        .where(eq(userPermissions.permissionId, permission.id));

      // Combine and deduplicate users
      const allUsers = new Map<string, User>();

      usersViaRoles.forEach(({ user }) => {
        allUsers.set(user.id, user);
      });

      usersViaDirect.forEach(({ user }) => {
        allUsers.set(user.id, user);
      });

      return Array.from(allUsers.values());
    } catch (error) {
      logger.error("Error getting users with permission:", error);
      return [];
    }
  }
}

// Legacy function aliases for backward compatibility
export async function checkUserPermission(
  userId: string,
  permissionName: string,
): Promise<boolean> {
  return await userHasPermission(userId, permissionName);
}

export async function hasPermission(
  userId: string,
  permissionName: string,
  tenantId?: string,
): Promise<boolean> {
  return await userHasPermission(userId, permissionName, tenantId);
}

export async function hasAnyPermission(
  userId: string,
  permissionNames: string[],
  tenantId?: string,
): Promise<boolean> {
  return await userHasAnyPermission(userId, permissionNames, tenantId);
}

export async function hasAllPermissions(
  userId: string,
  permissionNames: string[],
  tenantId?: string,
): Promise<boolean> {
  return await userHasAllPermissions(userId, permissionNames, tenantId);
}

/**
 * Assign role to user
 */
export async function assignRoleToUser(
  userId: string,
  roleName: string,
  tenantId?: string,
): Promise<boolean> {
  try {
    // Get role by name
    const role = await roleService.getRoleByName(roleName, tenantId);
    if (!role) {
      return false;
    }

    // Check if user already has this role
    const existingAssignment = await db
      .select()
      .from(userRoles)
      .where(and(eq(userRoles.userId, userId), eq(userRoles.roleId, role.id)))
      .limit(1)
      .then((rows) => rows[0] || null);

    if (existingAssignment) {
      return true; // Already assigned
    }

    // Assign role to user
    await db.insert(userRoles).values({
      userId,
      roleId: role.id,
      tenantId: role.tenantId,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Clear user caches
    clearUserPermissionsCache(userId);
    clearUserRolesCache(userId);

    return true;
  } catch (error) {
    logger.error("Error assigning role to user:", error);
    return false;
  }
}

/**
 * Remove role from user
 */
export async function removeRoleFromUser(
  userId: string,
  roleName: string,
  tenantId?: string,
): Promise<boolean> {
  try {
    // Get role by name
    const role = await roleService.getRoleByName(roleName, tenantId);
    if (!role) {
      return false;
    }

    // Remove role from user
    await db
      .delete(userRoles)
      .where(and(eq(userRoles.userId, userId), eq(userRoles.roleId, role.id)));

    // Clear user caches
    clearUserPermissionsCache(userId);
    clearUserRolesCache(userId);

    return true;
  } catch (error) {
    logger.error("Error removing role from user:", error);
    return false;
  }
}

/**
 * Sync user roles (replace all roles)
 */
export async function syncUserRoles(
  userId: string,
  roleNames: string[],
  tenantId?: string,
): Promise<boolean> {
  try {
    // Remove all existing roles for this user
    await db.delete(userRoles).where(eq(userRoles.userId, userId));

    // Add new roles
    for (const roleName of roleNames) {
      await assignRoleToUser(userId, roleName, tenantId);
    }

    return true;
  } catch (error) {
    logger.error("Error syncing user roles:", error);
    return false;
  }
}
