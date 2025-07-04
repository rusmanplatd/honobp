import type { Context } from "hono";
import { z } from "zod";
import * as userServiceModule from "../services/user.service";
import * as permissionService from "../services/permission.service";
import { validateRequestAndThrow } from "../utils/validator";
import { logger } from "../utils/observability";
import type { User } from "../db/schema";
import { db } from "../db";
import { roles, userRoles, tenants, userTenants, users } from "../db/schema";
import { eq, and, gte, or, isNull, lt, desc } from "drizzle-orm";
import { UserSchema, ErrorSchema, PaginationSchema } from "../utils/openapi";
import { sql } from "drizzle-orm";
import {
  userSchema,
  userResponseSchema,
  usersResponseSchema,
  errorResponseSchema,
  userIdParamSchema,
  createUserSchema,
  bulkCreateUsersSchema,
  updateUserSchema,
  bulkUpdateUsersSchema,
  bulkDeleteUsersSchema,
  assignRolesSchema,
  checkPermissionsSchema,
  roleIdParamSchema,
  successResponseSchema,
  permissionCheckResponseSchema,
  addUserToTenantsSchema,
  removeUserFromTenantsSchema,
  setPrimaryTenantSchema,
  getUserTenantsSchema,
  getUsersByTenantSchema,
  updateUserTenantSettingsSchema,
  bulkUpdateUserStatusSchema,
} from "../schemas/user.schema";
import type { BulkUpdateUserStatusInput } from "../schemas/user.schema";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  createdResponse,
  handleControllerError,
  badRequestResponse,
  conflictResponse,
} from "../utils/responseUtils";

const userServiceInstance = new userServiceModule.UserService();

/**
 * Get all users with pagination, filtering and sorting
 */
export async function getAllUsers(c: Context) {
  try {
    // Extract query parameters
    const query = c.req.query("q");
    const page = parseInt(c.req.query("page") || "1", 10);
    const limit = parseInt(c.req.query("limit") || "20", 10);
    const sortBy = c.req.query("sortBy") || "createdAt";
    const sortOrder = c.req.query("sortOrder") === "asc" ? "asc" : "desc";
    const roleFilter = c.req.query("roles")?.split(",") || [];
    const tenantId = c.get("tenantId") as string | undefined;

    // Get users with options
    const result = await userServiceInstance.getAllUsers({
      query,
      page,
      limit,
      sortBy,
      sortOrder: sortOrder as "asc" | "desc",
      roles: roleFilter,
      tenantId,
    });

    return successResponse(c, result);
  } catch (error) {
    return handleControllerError(c, error, "users");
  }
}

/**
 * Get user by ID
 */
export async function getUserById(c: Context) {
  try {
    const userId = c.req.param("id");

    const user = await userServiceModule.getUserById(userId);
    if (!user) {
      return notFoundResponse(c, "User not found");
    }

    // Remove password from response if it exists
    const { password, ...userWithoutPassword } = user as User & {
      password?: string;
    };
    return successResponse(c, userWithoutPassword);
  } catch (error) {
    return handleControllerError(c, error, "user");
  }
}

/**
 * Create a new user
 */
export async function createUser(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, createUserSchema);

    // Check if email is already in use
    const existingUser = await userServiceModule.getUserByEmail(data.email);
    if (existingUser) {
      return conflictResponse(
        c,
        "Email already in use",
        "EMAIL_ALREADY_EXISTS",
      );
    }

    const newUser = await userServiceModule.createUser(data);

    // Remove password from response if it exists
    const { password, ...userWithoutPassword } = newUser as User & {
      password?: string;
    };
    return createdResponse(c, userWithoutPassword);
  } catch (error) {
    return handleControllerError(c, error, "user creation");
  }
}

/**
 * Bulk create multiple users
 */
export async function bulkCreateUsers(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, bulkCreateUsersSchema);

    const result = await userServiceInstance.bulkCreateUsers(data.users);

    // Remove passwords from successful users
    const sanitizedResult = {
      success: result.success.map((user) => {
        const { password, ...userWithoutPassword } = user as User & {
          password?: string;
        };
        return userWithoutPassword;
      }),
      failed: result.failed,
    };

    return successResponse(c, sanitizedResult);
  } catch (error) {
    return handleControllerError(c, error, "bulk user creation");
  }
}

/**
 * Update an existing user
 */
export async function updateUser(c: Context) {
  try {
    const userId = c.req.param("id");
    const data = await validateRequestAndThrow(c, updateUserSchema);

    const updatedUser = await userServiceInstance.updateUser(userId, data);
    if (!updatedUser) {
      return notFoundResponse(c, "User not found");
    }

    // Remove password from response if it exists
    const { password, ...userWithoutPassword } = updatedUser as User & {
      password?: string;
    };
    return successResponse(c, userWithoutPassword);
  } catch (error) {
    if (error instanceof Error && error.message === "Email already in use") {
      return errorResponse(c, "Email already in use", 409);
    }
    return handleControllerError(c, error, "user update");
  }
}

/**
 * Bulk update multiple users
 */
export async function bulkUpdateUsers(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, bulkUpdateUsersSchema);

    const result = await userServiceInstance.bulkUpdateUsers(data.users);

    return successResponse(c, result);
  } catch (error) {
    return handleControllerError(c, error, "bulk user update");
  }
}

/**
 * Delete a user
 */
export async function deleteUser(c: Context) {
  try {
    const userId = c.req.param("id");
    if (!userId) {
      return badRequestResponse(c, "Invalid user ID");
    }

    const success = await userServiceInstance.deleteUser(userId);

    if (!success) {
      return notFoundResponse(c, "User not found");
    }

    return successResponse(c, { message: "User deleted successfully" });
  } catch (error) {
    return handleControllerError(c, error, "user deletion");
  }
}

/**
 * Bulk delete multiple users
 */
export async function bulkDeleteUsers(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, bulkDeleteUsersSchema);

    const result = await userServiceInstance.bulkDeleteUsers(data.userIds);

    return successResponse(c, result);
  } catch (error) {
    return handleControllerError(c, error, "bulk user deletion");
  }
}

// Get current user
export async function getCurrentUser(c: Context) {
  try {
    const userId = c.get("userId") as string | undefined;
    if (!userId) {
      return errorResponse(c, "Unauthorized", 401);
    }

    const user = await userServiceModule.getUserById(userId);
    if (!user) {
      return notFoundResponse(c, "User not found");
    }

    // Remove password from response if it exists
    const { password, ...userWithoutPassword } = user as User & {
      password?: string;
    };
    return successResponse(c, userWithoutPassword);
  } catch (error) {
    return handleControllerError(c, error, "current user");
  }
}

// Assign roles to a user
export async function assignRolesToUser(c: Context) {
  try {
    const userId = c.req.param("id");
    const data = await validateRequestAndThrow(c, assignRolesSchema);

    // Get role names from role IDs
    const roleNames = await Promise.all(
      data.roleIds.map(async (roleId) => {
        const role = await db
          .select()
          .from(roles)
          .where(eq(roles.id, roleId))
          .limit(1)
          .then((rows) => rows[0]);

        return role?.name || null;
      }),
    );

    // Filter out null values
    const validRoleNames = roleNames.filter(Boolean) as string[];

    const success = await userServiceModule.assignRolesToUser(
      userId,
      validRoleNames,
    );

    if (!success) {
      return notFoundResponse(c, "User not found");
    }

    return successResponse(c, { message: "Roles assigned successfully" });
  } catch (error) {
    return handleControllerError(c, error, "role assignment");
  }
}

// Check user permissions
export async function checkUserPermissions(c: Context) {
  try {
    const userId = c.req.param("id");
    if (!userId) {
      return errorResponse(c, "Invalid user ID", 400);
    }

    const data = await validateRequestAndThrow(c, checkPermissionsSchema);

    const permissions = data.permissions;

    // Check each permission individually
    const permissionResults = await Promise.all(
      permissions.map((permission) =>
        permissionService.userHasPermission(userId as string, permission),
      ),
    );

    // If all permissions are granted, return true
    const hasAllPermissions = permissionResults.every(
      (result) => result === true,
    );

    // If not all permissions are granted, find the missing ones
    const missingPermissions = hasAllPermissions
      ? []
      : permissions.filter((permission, index) => !permissionResults[index]);

    return successResponse(c, {
      hasPermission: hasAllPermissions,
      missingPermissions,
    });
  } catch (error) {
    return handleControllerError(c, error, "permission check");
  }
}

// Get users by role
export async function getUsersByRole(c: Context) {
  try {
    const roleId = c.req.param("roleId");

    const users = await userServiceInstance.getUsersByRole(roleId);

    return successResponse(c, users);
  } catch (error) {
    return handleControllerError(c, error, "users by role");
  }
}

// Get user analytics
export async function getUserAnalytics(c: Context) {
  try {
    const tenantId = c.get("tenantId") as string | undefined;

    // Get all users for tenant
    const usersData = await db
      .select()
      .from(users)
      .innerJoin(userTenants, eq(users.id, userTenants.userId))
      .where(eq(userTenants.tenantId, tenantId || ""))
      .orderBy(desc(users.createdAt));

    // Calculate analytics
    const totalUsers = usersData.length;
    const activeUsers = usersData.filter((u) => u.users.active).length;
    const inactiveUsers = totalUsers - activeUsers;
    const verifiedUsers = usersData.filter((u) => u.users.emailVerified).length;
    const unverifiedUsers = totalUsers - verifiedUsers;

    // Get user registration over time
    const now = new Date();
    const oneMonthAgo = new Date();
    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);

    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

    const last24Hours = new Date();
    last24Hours.setDate(last24Hours.getDate() - 1);

    const registrationsLastMonth = usersData.filter(
      (u) => new Date(u.users.createdAt) >= oneMonthAgo,
    ).length;

    const registrationsLastWeek = usersData.filter(
      (u) => new Date(u.users.createdAt) >= oneWeekAgo,
    ).length;

    const registrationsLast24Hours = usersData.filter(
      (u) => new Date(u.users.createdAt) >= last24Hours,
    ).length;

    // Calculate user activity scores
    const userActivities = usersData.map((u) => ({
      id: u.users.id,
      email: u.users.email,
      name: u.users.name,
      activityScore: calculateUserActivityScore(u.users),
    }));

    // Sort by activity score
    userActivities.sort((a, b) => b.activityScore - a.activityScore);

    // Get top 10 most active users
    const topActiveUsers = userActivities.slice(0, 10);

    return successResponse(c, {
      overview: {
        totalUsers,
        activeUsers,
        inactiveUsers,
        verifiedUsers,
        unverifiedUsers,
      },
      registrations: {
        lastMonth: registrationsLastMonth,
        lastWeek: registrationsLastWeek,
        last24Hours: registrationsLast24Hours,
      },
      topActiveUsers,
    });
  } catch (error) {
    return handleControllerError(c, error, "user analytics");
  }
}

// Helper function to calculate user activity score
function calculateUserActivityScore(user: any): number {
  let score = 0;

  // Base score for active users
  if (user.active) {
    score += 10;
  }

  // Score for verified email
  if (user.emailVerified) {
    score += 5;
  }

  // Score based on account age (newer accounts get fewer points)
  const accountAgeInDays =
    (Date.now() - new Date(user.createdAt).getTime()) / (1000 * 60 * 60 * 24);
  if (accountAgeInDays > 365) {
    score += 15; // Over a year
  } else if (accountAgeInDays > 180) {
    score += 10; // Over 6 months
  } else if (accountAgeInDays > 30) {
    score += 5; // Over a month
  }

  // Score based on last login (more recent = higher score)
  if (user.lastLoginAt) {
    const daysSinceLastLogin =
      (Date.now() - new Date(user.lastLoginAt).getTime()) /
      (1000 * 60 * 60 * 24);
    if (daysSinceLastLogin < 1) {
      score += 20; // Last 24 hours
    } else if (daysSinceLastLogin < 7) {
      score += 15; // Last week
    } else if (daysSinceLastLogin < 30) {
      score += 10; // Last month
    } else if (daysSinceLastLogin < 90) {
      score += 5; // Last 3 months
    }
  }

  return score;
}

// Get users with activity data
export async function getUsersWithActivity(c: Context) {
  try {
    const tenantId = c.get("tenantId") as string | undefined;
    const page = parseInt(c.req.query("page") || "1", 10);
    const limit = parseInt(c.req.query("limit") || "20", 10);
    const sortBy = c.req.query("sortBy") || "activityScore";
    const sortOrder = c.req.query("sortOrder") === "asc" ? "asc" : "desc";

    // Get all users for tenant
    const usersQuery = db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        active: users.active,
        emailVerified: users.emailVerified,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
        lastLoginAt: users.lastLoginAt,
      })
      .from(users)
      .innerJoin(userTenants, eq(users.id, userTenants.userId))
      .where(eq(userTenants.tenantId, tenantId || ""));

    // Count total users
    const totalUsers = await db
      .select({ count: sql`count(*)` })
      .from(users)
      .innerJoin(userTenants, eq(users.id, userTenants.userId))
      .where(eq(userTenants.tenantId, tenantId || ""))
      .then((result) => Number(result[0]?.count || 0));

    // Get users with pagination
    const usersData = await usersQuery.limit(limit).offset((page - 1) * limit);

    // Calculate activity scores
    const usersWithActivity = usersData.map((user) => ({
      ...user,
      activityScore: calculateUserActivityScore(user),
    }));

    // Sort by requested field
    if (sortBy === "activityScore") {
      usersWithActivity.sort((a, b) => {
        return sortOrder === "desc"
          ? b.activityScore - a.activityScore
          : a.activityScore - b.activityScore;
      });
    }

    return successResponse(c, {
      users: usersWithActivity,
      pagination: {
        page,
        limit,
        total: totalUsers,
        totalPages: Math.ceil(totalUsers / limit),
      },
    });
  } catch (error) {
    return handleControllerError(c, error, "users with activity");
  }
}

// Bulk update user status
export async function bulkUpdateUserStatus(c: Context) {
  try {
    // Validate request body against schema
    const data = await validateRequestAndThrow(c, bulkUpdateUserStatusSchema);

    const { userIds, status } = data;

    // Update users
    const updateResults = await Promise.all(
      userIds.map(async (userId) => {
        try {
          const updated = await userServiceInstance.updateUser(userId, {
            active: status,
          });
          return {
            userId,
            success: !!updated,
            error: updated ? null : "User not found",
          };
        } catch (error) {
          return {
            userId,
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
          };
        }
      }),
    );

    // Process results
    const successful = updateResults
      .filter((r) => r.success)
      .map((r) => r.userId);
    const failed = updateResults
      .filter((r) => !r.success)
      .map((r) => ({
        id: r.userId,
        reason: r.error || "Unknown error",
      }));

    return successResponse(c, {
      successful,
      failed,
      summary: {
        total: userIds.length,
        successful: successful.length,
        failed: failed.length,
      },
    });
  } catch (error) {
    return handleControllerError(c, error, "bulk status update");
  }
}

// Add user to tenants
export async function addUserToTenants(c: Context) {
  try {
    const userId = c.req.param("id");
    const data = await validateRequestAndThrow(c, addUserToTenantsSchema);

    const result = await userServiceInstance.addUserToTenants(
      userId,
      data.tenantIds,
      {
        primaryTenantId: data.primaryTenantId,
        displayNames: data.displayNames,
        descriptions: data.descriptions,
        colors: data.colors,
        icons: data.icons,
        orders: data.orders,
        attributes: data.attributes,
        status: data.status,
      },
    );

    return successResponse(c, result);
  } catch (error) {
    return handleControllerError(c, error, "adding user to tenants");
  }
}

// Remove user from tenants
export async function removeUserFromTenants(c: Context) {
  try {
    const userId = c.req.param("id");
    const data = await validateRequestAndThrow(c, removeUserFromTenantsSchema);

    const result = await userServiceInstance.removeUserFromTenants(
      userId,
      data.tenantIds,
    );

    return successResponse(c, result);
  } catch (error) {
    return handleControllerError(c, error, "removing user from tenants");
  }
}

// Set primary tenant for user
export async function setPrimaryTenant(c: Context) {
  try {
    const userId = c.req.param("id");
    const data = await validateRequestAndThrow(c, setPrimaryTenantSchema);

    const success = await userServiceInstance.setPrimaryTenant(
      userId,
      data.tenantId,
    );

    if (!success) {
      return errorResponse(c, "Failed to set primary tenant", 400);
    }

    return successResponse(c, { message: "Primary tenant set successfully" });
  } catch (error) {
    return handleControllerError(c, error, "setting primary tenant");
  }
}

// Get user tenants
export async function getUserTenants(c: Context) {
  try {
    const userId = c.req.param("id");

    const tenants = await userServiceInstance.getUserTenantsDetailed(userId);

    return successResponse(c, tenants);
  } catch (error) {
    return handleControllerError(c, error, "getting user tenants");
  }
}

// Get users by tenant
export async function getUsersByTenant(c: Context) {
  try {
    const tenantId = c.req.param("tenantId");
    const page = parseInt(c.req.query("page") || "1", 10);
    const limit = parseInt(c.req.query("limit") || "20", 10);
    const status = c.req.query("status");
    const search = c.req.query("search");

    const result = await userServiceInstance.getUsersByTenant(tenantId, {
      page,
      limit,
      status,
      search,
    });

    return successResponse(c, result);
  } catch (error) {
    return handleControllerError(c, error, "getting users by tenant");
  }
}

// Update user tenant settings
export async function updateUserTenantSettings(c: Context) {
  try {
    const userId = c.req.param("id");
    const data = await validateRequestAndThrow(
      c,
      updateUserTenantSettingsSchema,
    );

    const success = await userServiceInstance.updateUserTenantSettings(
      userId,
      data.tenantId,
      {
        displayName: data.displayName,
        description: data.description,
        color: data.color,
        icon: data.icon,
        order: data.order,
      },
    );

    if (!success) {
      return errorResponse(c, "Failed to update tenant settings", 400);
    }

    return successResponse(c, {
      message: "Tenant settings updated successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "updating tenant settings");
  }
}
