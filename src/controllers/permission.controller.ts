import type { Context } from "hono";
import { PermissionService } from "../services/permission.service";
import { z } from "zod";
import { zValidator } from "@hono/zod-validator";
import { db } from "../db";
import { permissions } from "../db/schema";
import { eq, and } from "drizzle-orm";
import { validateRequestAndThrow } from "../utils/validator";
import { logger } from "../utils/observability";
import {
  PermissionSchema,
  ErrorSchema,
  PaginationSchema,
} from "../utils/openapi";
import {
  createPermissionSchema,
  updatePermissionSchema,
  assignPermissionSchema,
  permissionIdParamSchema,
  permissionSchema,
  permissionResponseSchema,
  permissionsResponseSchema,
  successResponseSchema,
  errorResponseSchema,
} from "../schemas/permission.schema";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  badRequestResponse,
  createdResponse,
  handleControllerError,
} from "../utils/responseUtils";

const permissionService = new PermissionService();

/**
 * Get all permissions
 */
export async function getAllPermissions(c: Context) {
  try {
    const permissionsList = await db.select().from(permissions);
    return successResponse(c, permissionsList);
  } catch (error) {
    return handleControllerError(c, error, "permissions");
  }
}

/**
 * Get permission by ID
 */
export async function getPermissionById(c: Context) {
  try {
    const permissionId = c.req.param("id");

    if (!permissionId) {
      return badRequestResponse(c, "Invalid permission ID");
    }

    const permission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.id, permissionId))
      .then((rows) => rows[0]);

    if (!permission) {
      return notFoundResponse(c, "Permission not found");
    }

    return successResponse(c, permission);
  } catch (error) {
    return handleControllerError(c, error, "permission");
  }
}

/**
 * Create permission
 */
export async function createPermission(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, createPermissionSchema);

    // Check if permission name is already taken
    const existingPermission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.name, data.name))
      .limit(1);

    if (existingPermission.length > 0) {
      return badRequestResponse(c, "Permission name already exists");
    }

    // Create permission
    const newPermission = await db
      .insert(permissions)
      .values({
        name: data.name,
        description: data.description || null,
      })
      .returning()
      .then((rows) => rows[0]);

    return createdResponse(c, {
      message: "Permission created successfully",
      permission: newPermission,
    });
  } catch (error) {
    return handleControllerError(c, error, "permission creation");
  }
}

/**
 * Update permission
 */
export async function updatePermission(c: Context) {
  try {
    const permissionId = c.req.param("id");

    if (!permissionId) {
      return badRequestResponse(c, "Invalid permission ID");
    }

    const requestData = await validateRequestAndThrow(
      c,
      updatePermissionSchema,
    );

    // Check if permission exists
    const existingPermission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.id, permissionId))
      .limit(1)
      .then((rows) => rows[0]);

    if (!existingPermission) {
      return notFoundResponse(c, "Permission not found");
    }

    if (requestData.name) {
      // Check if name is already taken by another permission
      const nameExists = await db
        .select()
        .from(permissions)
        .where(eq(permissions.name, requestData.name))
        .limit(1);

      if (nameExists.length > 0 && nameExists[0]?.id !== permissionId) {
        return badRequestResponse(c, "Permission name already exists");
      }
    }

    // Update permission
    const updateData: any = {};
    if (requestData.name !== undefined) updateData.name = requestData.name;
    if (requestData.description !== undefined)
      updateData.description = requestData.description;

    const updatedPermission = await db
      .update(permissions)
      .set(updateData)
      .where(eq(permissions.id, permissionId))
      .returning()
      .then((rows) => rows[0]);

    return successResponse(c, {
      message: "Permission updated successfully",
      permission: updatedPermission,
    });
  } catch (error) {
    return handleControllerError(c, error, "permission update");
  }
}

/**
 * Delete permission
 */
export async function deletePermission(c: Context) {
  try {
    const permissionId = c.req.param("id");

    if (!permissionId) {
      return badRequestResponse(c, "Invalid permission ID");
    }

    // Check if permission exists
    const existingPermission = await db
      .select()
      .from(permissions)
      .where(eq(permissions.id, permissionId))
      .limit(1)
      .then((rows) => rows[0]);

    if (!existingPermission) {
      return notFoundResponse(c, "Permission not found");
    }

    // Delete permission
    await db.delete(permissions).where(eq(permissions.id, permissionId));

    return successResponse(c, {
      message: "Permission deleted successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "permission deletion");
  }
}
