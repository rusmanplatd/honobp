import { db } from "../db";
import {
  roles,
  permissions,
  rolePermissions,
  userRoles,
  tenants,
} from "../db/schema";
import { eq, and, inArray, sql, isNull, ne } from "drizzle-orm";
import * as permissionCache from "../utils/permissionCache";
import type { Role, NewRole, Permission } from "../db/schema";
import { logger } from "../utils/observability";
import { validateRequestAndThrow } from "../utils/validator";
import {
  badRequestResponse,
  notFoundResponse,
  successResponse,
  errorResponse,
} from "../utils/responseUtils";

/**
 * Get all roles with their permissions
 */
export async function getAllRoles(): Promise<
  (Role & { permissions: string[] })[]
> {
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
          .innerJoin(
            permissions,
            eq(rolePermissions.permissionId, permissions.id),
          )
          .where(eq(rolePermissions.roleId, role.id));

        const permissionNames = rolePermissionsList.map(
          (rp) => rp.permission.name,
        );

        return {
          ...role,
          permissions: permissionNames,
        };
      }),
    );

    return rolesWithPermissions;
  } catch (error) {
    logger.error("Error getting all roles:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw error;
  }
}

/**
 * Get all roles for a specific tenant
 */
export async function getTenantRoles(
  tenantId: string,
): Promise<(Role & { permissions: string[] })[]> {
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
        const permissionNames = allPermissions.map((p) => p.name);

        return {
          ...role,
          permissions: permissionNames,
        };
      }),
    );

    return rolesWithPermissions;
  } catch (error) {
    logger.error("Error getting tenant roles:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      tenantId,
    });
    return [];
  }
}

/**
 * Get role by ID with permissions
 */
export async function getRoleById(
  roleId: string,
): Promise<(Role & { permissions: string[] }) | null> {
  try {
    // Get role
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1)
      .then((rows) => rows[0] || null);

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

    const permissionNames = rolePermissionsList.map((rp) => rp.permission.name);

    return {
      ...role,
      permissions: permissionNames,
    };
  } catch (error) {
    logger.error("Error getting role by ID:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
    });
    throw error;
  }
}

/**
 * Get role by name with permissions
 */
export async function getRoleByName(
  roleName: string,
  tenantId?: string,
): Promise<(Role & { permissions: string[] }) | null> {
  try {
    // Get role
    let whereConditions = [eq(roles.name, roleName)];

    // Add tenant filter if provided
    if (tenantId !== undefined) {
      if (tenantId) {
        whereConditions.push(eq(roles.tenantId, tenantId));
      } else {
        whereConditions.push(isNull(roles.tenantId));
      }
    }

    const role = await db
      .select()
      .from(roles)
      .where(and(...whereConditions))
      .limit(1)
      .then((rows) => rows[0] || null);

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

    const permissionNames = rolePermissionsList.map((rp) => rp.permission.name);

    return {
      ...role,
      permissions: permissionNames,
    };
  } catch (error) {
    logger.error("Error getting role by name:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      roleName,
      tenantId,
    });
    throw error;
  }
}

/**
 * Create a new role with permissions
 */
export async function createRole(roleData: {
  name: string;
  description?: string;
  permissions?: string[];
  tenantId?: string;
}): Promise<Role | null> {
  try {
    // Create role
    const role = await db
      .insert(roles)
      .values({
        name: roleData.name,
        description: roleData.description,
        tenantId: roleData.tenantId || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning()
      .then((rows) => rows[0]);

    if (!role) {
      return null;
    }

    // Assign permissions if provided
    if (roleData.permissions && roleData.permissions.length > 0) {
      await givePermissionsToRole(
        role.id,
        roleData.permissions,
        roleData.tenantId || undefined,
      );
    }

    // Clear permission cache since new role was created
    permissionCache.clearPermissionCache();

    return role;
  } catch (error) {
    logger.error("Error creating role:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      roleData,
    });
    throw error;
  }
}

/**
 * Update role
 */
export async function updateRole(
  roleId: string,
  roleData: {
    name?: string;
    description?: string;
    permissions?: string[];
  },
): Promise<Role | null> {
  try {
    // Check if role exists
    const existingRole = await db
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1)
      .then((rows) => rows[0] || null);

    if (!existingRole) {
      return null;
    }

    // Update role
    const updatedRole = await db
      .update(roles)
      .set({
        name: roleData.name !== undefined ? roleData.name : existingRole.name,
        description:
          roleData.description !== undefined
            ? roleData.description
            : existingRole.description,
        updatedAt: new Date(),
      })
      .where(eq(roles.id, roleId))
      .returning()
      .then((rows) => rows[0] || null);

    if (!updatedRole) {
      return null;
    }

    // Update permissions if provided
    if (roleData.permissions !== undefined) {
      await syncRolePermissions(
        roleId,
        roleData.permissions,
        existingRole.tenantId || undefined,
      );
    }

    // Clear permission cache since role was updated
    permissionCache.clearPermissionCache();

    return updatedRole;
  } catch (error) {
    logger.error("Error updating role:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
      roleData,
    });
    throw error;
  }
}

/**
 * Delete role
 */
export async function deleteRole(roleId: string): Promise<boolean> {
  try {
    // Check if role exists
    const existingRole = await db
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1)
      .then((rows) => rows[0] || null);

    if (!existingRole) {
      return false;
    }

    // Delete role (cascade will handle role_permissions and user_roles)
    await db.delete(roles).where(eq(roles.id, roleId));

    // Clear permission cache since role was deleted
    permissionCache.clearPermissionCache();

    return true;
  } catch (error) {
    logger.error("Error deleting role:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
    });
    throw error;
  }
}

/**
 * Count users with a specific role
 */
export async function countUsersWithRole(roleId: string): Promise<number> {
  try {
    const result = await db
      .select({ count: sql<number>`count(*)` })
      .from(userRoles)
      .where(eq(userRoles.roleId, roleId));

    return result[0]?.count || 0;
  } catch (error) {
    logger.error("Error counting users with role:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
    });
    return 0;
  }
}

/**
 * Sync role permissions (replace all permissions)
 */
export async function syncRolePermissions(
  roleId: string,
  permissionNames: string[],
  tenantId?: string,
): Promise<boolean> {
  try {
    // Remove all existing permissions for this role
    await db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));

    // Add new permissions
    if (permissionNames.length > 0) {
      await givePermissionsToRole(roleId, permissionNames, tenantId);
    }

    // Clear permission cache since role permissions changed
    permissionCache.clearPermissionCache();

    return true;
  } catch (error) {
    logger.error("Error syncing role permissions:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
      permissionNames,
    });
    return false;
  }
}

/**
 * Get all permissions for a role
 */
export async function getAllRolePermissions(
  roleId: string,
): Promise<Permission[]> {
  try {
    const result = await db
      .select({
        permission: permissions,
      })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, roleId));

    return result.map((r) => r.permission);
  } catch (error) {
    logger.error("Error getting all role permissions:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
    });
    return [];
  }
}

/**
 * Add permission to role
 */
export async function addPermissionToRole(
  roleId: string,
  permissionName: string,
): Promise<boolean> {
  try {
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1)
      .then((rows) => rows[0] || null);

    if (!role) {
      return false;
    }

    // Find or create permission
    let permission = await db
      .select()
      .from(permissions)
      .where(
        and(
          eq(permissions.name, permissionName),
          role.tenantId
            ? eq(permissions.tenantId, role.tenantId)
            : isNull(permissions.tenantId),
        ),
      )
      .limit(1)
      .then((rows) => rows[0] || null);

    if (!permission) {
      // Create permission
      permission = await db
        .insert(permissions)
        .values({
          name: permissionName,
          description: `Permission for ${permissionName}`,
          tenantId: role.tenantId,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning()
        .then((rows) => rows[0] || null);
    }

    if (!permission) {
      return false;
    }

    // Check if permission is already assigned to role
    const existingAssignment = await db
      .select()
      .from(rolePermissions)
      .where(
        and(
          eq(rolePermissions.roleId, roleId),
          eq(rolePermissions.permissionId, permission.id),
        ),
      )
      .limit(1)
      .then((rows) => rows[0] || null);

    if (existingAssignment) {
      return true; // Already assigned
    }

    // Assign permission to role
    await db.insert(rolePermissions).values({
      roleId,
      permissionId: permission.id,
      tenantId: role.tenantId,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Clear permission cache since role permissions changed
    permissionCache.clearPermissionCache();

    return true;
  } catch (error) {
    logger.error("Error adding permission to role:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
      permissionName,
    });
    return false;
  }
}

/**
 * Remove permission from role
 */
export async function removePermissionFromRole(
  roleId: string,
  permissionName: string,
): Promise<boolean> {
  try {
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1)
      .then((rows) => rows[0] || null);

    if (!role) {
      return false;
    }

    // Find permission
    const permission = await db
      .select()
      .from(permissions)
      .where(
        and(
          eq(permissions.name, permissionName),
          role.tenantId
            ? eq(permissions.tenantId, role.tenantId)
            : isNull(permissions.tenantId),
        ),
      )
      .limit(1)
      .then((rows) => rows[0] || null);

    if (!permission) {
      return false;
    }

    // Remove permission from role
    await db
      .delete(rolePermissions)
      .where(
        and(
          eq(rolePermissions.roleId, roleId),
          eq(rolePermissions.permissionId, permission.id),
        ),
      );

    // Clear permission cache since role permissions changed
    permissionCache.clearPermissionCache();

    return true;
  } catch (error) {
    logger.error("Error removing permission from role:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      roleId,
      permissionName,
    });
    return false;
  }
}

/**
 * Give multiple permissions to a role
 */
async function givePermissionsToRole(
  roleId: string,
  permissionNames: string[],
  tenantId?: string,
): Promise<void> {
  for (const permissionName of permissionNames) {
    await addPermissionToRole(roleId, permissionName);
  }
}
