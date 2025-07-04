import type { Context, Next } from "hono";
import { HTTPException } from "hono/http-exception";
import * as permissionService from "../services/permission.service";
import {
  getUserPermissionsFromCache,
  cacheUserPermissions,
} from "../utils/permissionCache";
import { logger } from "../utils/observability";

/**
 * Middleware to check if a user has a specific permission
 */
export const permissionMiddleware = (permission: string) => {
  return async (c: Context, next: Next) => {
    try {
      const userId = c.get("userId");
      const tenantId = c.get("tenantId");

      if (!userId) {
        throw new HTTPException(401, { message: "Unauthorized" });
      }

      // Check if permissions are cached
      const cachedPermissions = await getUserPermissionsFromCache(
        userId,
        tenantId,
      );

      if (cachedPermissions) {
        // Use cached permissions
        // Check for direct match or wildcard match
        const hasDirectMatch = cachedPermissions.includes(permission);
        const hasWildcardMatch = cachedPermissions.some((cachedPerm) =>
          permissionService.permissionMatchesPattern(permission, cachedPerm),
        );

        if (hasDirectMatch || hasWildcardMatch) {
          await next();
          return;
        }
      } else {
        // Get permissions from database
        const hasPermission = await permissionService.userHasPermission(
          userId,
          permission,
          tenantId,
        );

        if (hasPermission) {
          // Cache permissions for future requests
          const allPermissions =
            await permissionService.getAllPermissionsForUser(userId, tenantId);
          await cacheUserPermissions(
            userId,
            tenantId,
            allPermissions.map((p) => p.name),
          );

          await next();
          return;
        }
      }

      throw new HTTPException(403, {
        message: `Permission denied: ${permission} required`,
      });
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      logger.error("Permission middleware error:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        permission,
        userId: c.get("userId"),
      });
      throw new HTTPException(500, { message: "Internal server error" });
    }
  };
};

/**
 * Middleware to check if a user has any of the specified permissions
 */
export const anyPermissionMiddleware = (permissions: string[]) => {
  return async (c: Context, next: Next) => {
    try {
      const userId = c.get("userId");
      const tenantId = c.get("tenantId");

      if (!userId) {
        throw new HTTPException(401, { message: "Unauthorized" });
      }

      // Check if permissions are cached
      const cachedPermissions = await getUserPermissionsFromCache(
        userId,
        tenantId,
      );

      if (cachedPermissions) {
        // Use cached permissions
        // Check for direct match or wildcard match for any permission
        const hasAnyPermission = permissions.some((permission) => {
          const hasDirectMatch = cachedPermissions.includes(permission);
          const hasWildcardMatch = cachedPermissions.some((cachedPerm) =>
            permissionService.permissionMatchesPattern(permission, cachedPerm),
          );
          return hasDirectMatch || hasWildcardMatch;
        });

        if (hasAnyPermission) {
          await next();
          return;
        }
      } else {
        // Get permissions from database
        const hasAnyPermission = await permissionService.userHasAnyPermission(
          userId,
          permissions,
          tenantId,
        );

        if (hasAnyPermission) {
          // Cache permissions for future requests
          const allPermissions =
            await permissionService.getAllPermissionsForUser(userId, tenantId);
          await cacheUserPermissions(
            userId,
            tenantId,
            allPermissions.map((p) => p.name),
          );

          await next();
          return;
        }
      }

      throw new HTTPException(403, {
        message: `Permission denied: One of [${permissions.join(", ")}] required`,
      });
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      logger.error("Permission middleware error:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        permissions,
        userId: c.get("userId"),
      });
      throw new HTTPException(500, { message: "Internal server error" });
    }
  };
};

/**
 * Middleware to check if a user has all of the specified permissions
 */
export const allPermissionsMiddleware = (permissions: string[]) => {
  return async (c: Context, next: Next) => {
    try {
      const userId = c.get("userId");
      const tenantId = c.get("tenantId");

      if (!userId) {
        throw new HTTPException(401, { message: "Unauthorized" });
      }

      // Check if permissions are cached
      const cachedPermissions = await getUserPermissionsFromCache(
        userId,
        tenantId,
      );

      if (cachedPermissions) {
        // Use cached permissions
        // Check for direct match or wildcard match for all permissions
        const hasAllPermissions = permissions.every((permission) => {
          const hasDirectMatch = cachedPermissions.includes(permission);
          const hasWildcardMatch = cachedPermissions.some((cachedPerm) =>
            permissionService.permissionMatchesPattern(permission, cachedPerm),
          );
          return hasDirectMatch || hasWildcardMatch;
        });

        if (hasAllPermissions) {
          await next();
          return;
        }
      } else {
        // Get permissions from database
        const hasAllPermissions = await permissionService.userHasAllPermissions(
          userId,
          permissions,
          tenantId,
        );

        if (hasAllPermissions) {
          // Cache permissions for future requests
          const allPermissions =
            await permissionService.getAllPermissionsForUser(userId, tenantId);
          await cacheUserPermissions(
            userId,
            tenantId,
            allPermissions.map((p) => p.name),
          );

          await next();
          return;
        }
      }

      throw new HTTPException(403, {
        message: `Permission denied: All of [${permissions.join(", ")}] required`,
      });
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      logger.error("Permission middleware error:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        permissions,
        userId: c.get("userId"),
      });
      throw new HTTPException(500, { message: "Internal server error" });
    }
  };
};
