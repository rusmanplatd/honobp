import type { Context } from "hono";
import { db } from "../db/index";
import {
  roles,
  permissions,
  rolePermissions,
  userRoles,
  users,
} from "../db/schema";
import { eq, and, ne } from "drizzle-orm";
import * as roleService from "../services/role.service";
import { validateRequestAndThrow } from "../utils/validator";
import { logger } from "../utils/observability";
import { z } from "zod";
import { createRoleSchema, updateRoleSchema } from "../schemas/role.schema";
import {
  successResponse,
  handleControllerError,
  notFoundResponse,
  badRequestResponse,
  errorResponse,
  createdResponse,
} from "../utils/responseUtils";

/**
 * Get all roles
 */
export async function getAllRoles(c: Context) {
  try {
    const rolesList = await roleService.getAllRoles();
    return successResponse(c, rolesList);
  } catch (error) {
    return handleControllerError(c, error, "roles");
  }
}

/**
 * Get role by ID
 */
export async function getRoleById(c: Context) {
  try {
    const roleId = c.req.param("id");

    if (!roleId) {
      return badRequestResponse(c, "Invalid role ID");
    }

    const role = await roleService.getRoleById(roleId);

    if (!role) {
      return notFoundResponse(c, "Role not found");
    }

    return successResponse(c, role);
  } catch (error) {
    return handleControllerError(c, error, "role");
  }
}

/**
 * Create a new role
 */
export async function createRole(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, createRoleSchema);

    // Check if role name is already taken
    const existingRole = await db
      .select()
      .from(roles)
      .where(eq(roles.name, data.name))
      .limit(1);

    if (existingRole.length > 0) {
      return badRequestResponse(c, "Role name already exists");
    }

    // Create role
    const newRole = await roleService.createRole(data);

    if (!newRole) {
      return errorResponse(c, "Failed to create role", 500);
    }

    return createdResponse(c, {
      message: "Role created successfully",
      role: newRole,
    });
  } catch (error) {
    return handleControllerError(c, error, "role creation");
  }
}

/**
 * Update an existing role
 */
export async function updateRole(c: Context) {
  try {
    const roleId = c.req.param("id");

    if (!roleId) {
      return badRequestResponse(c, "Invalid role ID");
    }

    const data = await validateRequestAndThrow(c, updateRoleSchema);

    // Check if role exists
    const existingRole = await roleService.getRoleById(roleId);

    if (!existingRole) {
      return notFoundResponse(c, "Role not found");
    }

    if (data.name) {
      // Check if name is already taken by another role
      const nameExists = await db
        .select()
        .from(roles)
        .where(and(eq(roles.name, data.name), ne(roles.id, roleId)))
        .limit(1);

      if (nameExists.length > 0) {
        return badRequestResponse(c, "Role name already exists");
      }
    }

    // Update role - convert null to undefined for description
    const updateData = {
      ...data,
      description: data.description === null ? undefined : data.description,
    };
    const updatedRole = await roleService.updateRole(roleId, updateData);

    if (!updatedRole) {
      return errorResponse(c, "Failed to update role", 500);
    }

    return successResponse(c, {
      message: "Role updated successfully",
      role: updatedRole,
    });
  } catch (error) {
    return handleControllerError(c, error, "role update");
  }
}

/**
 * Delete a role
 */
export async function deleteRole(c: Context) {
  try {
    const roleId = c.req.param("id");

    if (!roleId) {
      return badRequestResponse(c, "Invalid role ID");
    }

    // Check if role exists
    const existingRole = await roleService.getRoleById(roleId);

    if (!existingRole) {
      return notFoundResponse(c, "Role not found");
    }

    // Check if any users have this role
    const usersWithRole = await roleService.countUsersWithRole(roleId);

    if (usersWithRole > 0) {
      return badRequestResponse(
        c,
        "Cannot delete role that is assigned to users. Please remove all users from this role first.",
      );
    }

    // Delete role
    const deleted = await roleService.deleteRole(roleId);

    if (!deleted) {
      return errorResponse(c, "Failed to delete role", 500);
    }

    return successResponse(c, {
      message: "Role deleted successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "role deletion");
  }
}

/**
 * Get all permissions for a role
 */
export async function getRolePermissions(c: Context) {
  try {
    const roleId = c.req.param("id");

    if (!roleId) {
      return badRequestResponse(c, "Invalid role ID");
    }

    const role = await roleService.getRoleById(roleId);

    if (!role) {
      return notFoundResponse(c, "Role not found");
    }

    const rolePermissions = await roleService.getAllRolePermissions(roleId);

    return successResponse(c, {
      role: role.name,
      permissions: rolePermissions,
    });
  } catch (error) {
    return handleControllerError(c, error, "role permissions");
  }
}

/**
 * Add permission to role
 */
export async function addPermissionToRole(c: Context) {
  try {
    const roleId = c.req.param("id");

    if (!roleId) {
      return badRequestResponse(c, "Invalid role ID");
    }

    const data = await validateRequestAndThrow(
      c,
      z.object({
        permissionId: z.string(),
      }),
    );

    // Check if role exists
    const role = await roleService.getRoleById(roleId);

    if (!role) {
      return notFoundResponse(c, "Role not found");
    }

    // Check if permission exists
    const permission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.id, data.permissionId))
      .limit(1)
      .then((rows) => rows[0]);

    if (!permission) {
      return notFoundResponse(c, "Permission not found");
    }

    // Check if permission is already assigned to role
    const existingAssignment = await db
      .select()
      .from(rolePermissions)
      .where(
        and(
          eq(rolePermissions.roleId, roleId),
          eq(rolePermissions.permissionId, data.permissionId),
        ),
      )
      .limit(1);

    if (existingAssignment.length > 0) {
      return badRequestResponse(c, "Permission already assigned to role");
    }

    // Assign permission to role using permission name
    const success = await roleService.addPermissionToRole(
      roleId,
      permission.name,
    );

    if (!success) {
      return errorResponse(c, "Failed to assign permission to role", 500);
    }

    return successResponse(c, {
      message: "Permission assigned to role successfully",
      role: role.name,
      permission: permission.name,
    });
  } catch (error) {
    return handleControllerError(c, error, "permission assignment");
  }
}

/**
 * Remove permission from role
 */
export async function removePermissionFromRole(c: Context) {
  try {
    const roleId = c.req.param("id");

    if (!roleId) {
      return badRequestResponse(c, "Invalid role ID");
    }

    const data = await validateRequestAndThrow(
      c,
      z.object({
        permissionId: z.string(),
      }),
    );

    // Check if role exists
    const role = await roleService.getRoleById(roleId);

    if (!role) {
      return notFoundResponse(c, "Role not found");
    }

    // Check if permission exists
    const permission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.id, data.permissionId))
      .limit(1)
      .then((rows) => rows[0]);

    if (!permission) {
      return notFoundResponse(c, "Permission not found");
    }

    // Check if permission is assigned to role
    const existingAssignment = await db
      .select()
      .from(rolePermissions)
      .where(
        and(
          eq(rolePermissions.roleId, roleId),
          eq(rolePermissions.permissionId, data.permissionId),
        ),
      )
      .limit(1);

    if (existingAssignment.length === 0) {
      return badRequestResponse(c, "Permission not assigned to role");
    }

    // Remove permission from role using permission name
    const success = await roleService.removePermissionFromRole(
      roleId,
      permission.name,
    );

    if (!success) {
      return errorResponse(c, "Failed to remove permission from role", 500);
    }

    return successResponse(c, {
      message: "Permission removed from role successfully",
      role: role.name,
      permission: permission.name,
    });
  } catch (error) {
    return handleControllerError(c, error, "permission removal");
  }
}
