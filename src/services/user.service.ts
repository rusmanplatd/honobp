import { db } from "../db";
import {
  users,
  roles,
  permissions,
  userRoles,
  rolePermissions,
  userPermissions,
  mfaSettings,
  userTenants,
  tenants,
} from "../db/schema";
import {
  eq,
  and,
  or,
  like,
  ilike,
  sql,
  desc,
  asc,
  inArray,
  isNull,
  ne,
} from "drizzle-orm";
import { hash, compare } from "bcryptjs";
import * as permissionService from "./permission.service";
import { clearUserPermissionCache } from "../utils/permissionCache";
import { logger } from "../utils/observability";
import { getUserPrimaryTenant } from "../utils/tenantUtils";
import { hashPassword } from "../utils/auth";
import type { User, NewUser } from "../db/schema";
import { ulid } from "ulid";
import {
  clearPermissionCache,
  getUserPermissionsFromCache,
  cacheUserPermissions,
  clearUserRolesCache,
  hasPermissionInCache,
  cachePermissionResult,
  hasRoleInCache,
} from "../utils/permissionCache";
import { getCache } from "../utils/cache";
import {
  optimizedQuery,
  optimizedBatchQuery,
  getQueryBuilder,
} from "../utils/database-optimizer";

// Enhanced cache for user operations
const userCache = getCache("users");
const CACHE_TTL = 300; // 5 minutes

/**
 * Get all users with their roles
 */
export async function getAllUsers(): Promise<(User & { roles?: string[] })[]> {
  try {
    // Get all users
    const usersList = await db.select().from(users);

    // Get roles for each user
    const usersWithRoles = await Promise.all(
      usersList.map(async (user) => {
        const userRoleNames = await permissionService.getUserRoles(user.id);
        return {
          ...user,
          roles: userRoleNames,
        };
      }),
    );

    return usersWithRoles;
  } catch (error) {
    logger.error("Error getting all users:", { error });
    throw error;
  }
}

/**
 * Get user by ID with roles
 */
export async function getUserById(
  userId: string,
): Promise<(User & { roles?: string[]; permissions?: string[] }) | null> {
  try {
    // Get user
    const user = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
      .then((rows) => rows[0] || null);

    if (!user) {
      return null;
    }

    // Get user roles
    const userRoleNames = await permissionService.getUserRoles(userId);

    // Get user permissions
    const userPermissions = await permissionService.getUserPermissions(userId);

    return {
      ...user,
      roles: userRoleNames,
      permissions: userPermissions,
    };
  } catch (error) {
    logger.error("Error getting user by ID:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
    });
    throw error;
  }
}

/**
 * Get user by email
 */
export async function getUserByEmail(
  email: string,
  tenantId?: string,
): Promise<User | null> {
  try {
    if (!tenantId) {
      // Get user by email without tenant filter
      const user = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1)
        .then((rows) => rows[0] || null);

      return user;
    }

    // Get user by email with tenant filter
    const results = await db
      .select({
        user: users,
      })
      .from(users)
      .innerJoin(
        userTenants,
        and(
          eq(users.id, userTenants.userId),
          eq(userTenants.tenantId, tenantId),
          eq(userTenants.status, "active"),
        ),
      )
      .where(eq(users.email, email))
      .limit(1);

    if (results.length === 0) {
      return null;
    }

    return results[0].user;
  } catch (error) {
    logger.error("Error getting user by email:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      email,
      tenantId,
    });
    return null;
  }
}

/**
 * Create a new user
 */
export async function createUser(userData: {
  name: string;
  email: string;
  password?: string;
  roles?: string[];
  tenantIds: string[];
  primaryTenantId?: string;
}): Promise<User | null> {
  try {
    // Check if email is already taken
    const existingUser = await getUserByEmail(userData.email);
    if (existingUser) {
      throw new Error("Email already in use");
    }

    // Prepare user data
    const newUserData: NewUser = {
      name: userData.name,
      email: userData.email,
    };

    // Add password if provided
    if (userData.password) {
      newUserData.password = await hashPassword(userData.password);
    }

    // Create user
    const newUser = await db
      .insert(users)
      .values(newUserData)
      .returning()
      .then((rows) => rows[0]);

    if (!newUser) {
      throw new Error("Failed to create user");
    }

    // Add user to tenants
    if (userData.tenantIds && userData.tenantIds.length > 0) {
      const userService = new UserService();
      await userService.addUserToTenants(newUser.id, userData.tenantIds, {
        primaryTenantId: userData.primaryTenantId,
      });
    }

    // Assign roles if provided (assign to primary tenant)
    if (
      userData.roles &&
      userData.roles.length > 0 &&
      userData.primaryTenantId
    ) {
      for (const roleName of userData.roles) {
        // Find role by name
        const role = await db
          .select()
          .from(roles)
          .where(
            and(
              eq(roles.name, roleName),
              eq(roles.tenantId, userData.primaryTenantId),
            ),
          )
          .limit(1)
          .then((rows) => rows[0]);

        if (role) {
          // Assign role to user
          await db.insert(userRoles).values({
            userId: newUser.id,
            roleId: role.id,
          });
        }
      }
    }

    logger.info("User created successfully", {
      userId: newUser.id,
      email: newUser.email,
      tenantId: userData.tenantId,
      roles: userData.roles,
    });

    return newUser;
  } catch (error) {
    logger.error("Error creating user:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      email: userData.email,
    });
    throw error;
  }
}

/**
 * Update a user
 */
export async function updateUser(
  userId: string,
  userData: {
    name?: string;
    email?: string;
    password?: string;
    roles?: string[];
    active?: boolean;
    emailVerified?: boolean;
  },
): Promise<User | null> {
  try {
    // Check if user exists
    const existingUser = await getUserById(userId);
    if (!existingUser) {
      throw new Error("User not found");
    }

    // Prepare update data
    const updateData: Partial<User> = {};

    if (userData.name !== undefined) {
      updateData.name = userData.name;
    }

    if (userData.email !== undefined) {
      // Check if email is already taken by another user
      const emailExists = await db
        .select()
        .from(users)
        .where(and(eq(users.email, userData.email), ne(users.id, userId)))
        .limit(1);

      if (emailExists.length > 0) {
        throw new Error("Email already in use");
      }

      updateData.email = userData.email;
    }

    if (userData.password !== undefined) {
      updateData.password = await hashPassword(userData.password);
      updateData.passwordChangedAt = new Date();
    }

    if (userData.active !== undefined) {
      updateData.active = userData.active;
    }

    if (userData.emailVerified !== undefined) {
      updateData.emailVerified = userData.emailVerified;
    }

    // Update timestamp
    updateData.updatedAt = new Date();

    // Update user
    const updatedUser = await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, userId))
      .returning()
      .then((rows) => rows[0]);

    if (!updatedUser) {
      throw new Error("Failed to update user");
    }

    // Update roles if provided
    if (userData.roles && Array.isArray(userData.roles)) {
      // Get user's primary tenant
      const primaryTenant = await getUserPrimaryTenant(userId);

      if (primaryTenant) {
        // Get existing roles
        const existingRoles = await db
          .select({
            role: roles,
          })
          .from(userRoles)
          .innerJoin(roles, eq(userRoles.roleId, roles.id))
          .where(
            and(
              eq(userRoles.userId, userId),
              eq(userRoles.tenantId, primaryTenant.id),
            ),
          );

        const existingRoleNames = existingRoles.map((r) => r.role.name);

        // Roles to add
        const rolesToAdd = userData.roles.filter(
          (r) => !existingRoleNames.includes(r),
        );

        // Roles to remove
        const rolesToRemove = existingRoleNames.filter(
          (r) => !userData.roles!.includes(r),
        );

        // Add new roles
        for (const roleName of rolesToAdd) {
          const role = await db
            .select()
            .from(roles)
            .where(
              and(
                eq(roles.name, roleName),
                eq(roles.tenantId, primaryTenant.id),
              ),
            )
            .limit(1)
            .then((rows) => rows[0]);

          if (role) {
            await db.insert(userRoles).values({
              userId,
              roleId: role.id,
              tenantId: primaryTenant.id,
              grantedAt: new Date(),
            });
          }
        }

        // Remove roles
        for (const roleName of rolesToRemove) {
          const role = existingRoles.find((r) => r.role.name === roleName);

          if (role) {
            await db
              .delete(userRoles)
              .where(
                and(
                  eq(userRoles.userId, userId),
                  eq(userRoles.roleId, role.role.id),
                  eq(userRoles.tenantId, primaryTenant.id),
                ),
              );
          }
        }

        // Clear permission cache
        await clearUserPermissionCache(userId, primaryTenant.id);
      }
    }

    return updatedUser;
  } catch (error) {
    logger.error("Error updating user:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      userData,
    });
    throw error;
  }
}

/**
 * Delete a user
 */
export async function deleteUser(id: string): Promise<boolean> {
  try {
    // Check if user exists
    const existingUser = await getUserById(id);
    if (!existingUser) {
      throw new Error("User not found");
    }

    // Delete user
    const result = await db.delete(users).where(eq(users.id, id)).returning();

    // Clear permission cache
    await clearUserPermissionCache(id);
    await clearUserRolesCache(id);

    return result.length > 0;
  } catch (error) {
    logger.error("Error deleting user:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId: id,
    });
    throw error;
  }
}

/**
 * Check if a user has direct permission (not through roles)
 */
export async function hasDirectPermission(
  userId: string,
  permissionName: string,
): Promise<boolean> {
  return permissionService.hasPermission(userId, permissionName);
}

/**
 * Assign multiple roles to a user
 */
export async function assignRolesToUser(
  userId: string,
  roleNames: string[],
): Promise<boolean> {
  return permissionService.syncRoles(userId, roleNames);
}

/**
 * Get users with a specific role
 */
export async function getUsersByRole(roleName: string): Promise<User[]> {
  try {
    // Find the role
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.name, roleName))
      .limit(1)
      .then((rows) => rows[0]);

    if (!role) {
      return [];
    }

    // Get users with this role
    const usersWithRole = await db
      .select({
        user: users,
      })
      .from(userRoles)
      .innerJoin(users, eq(userRoles.userId, users.id))
      .where(eq(userRoles.roleId, role.id));

    return usersWithRole.map((entry) => entry.user);
  } catch (error) {
    logger.error("Error getting users by role:", { error, roleName });
    throw error;
  }
}

/**
 * Get users with a specific permission
 */
export async function getUsersByPermission(
  permissionName: string,
): Promise<User[]> {
  try {
    // This is more complex as permissions are assigned to roles, not users directly
    // First, we need to find all users and check each one
    const allUsers = await db.select().from(users);

    // Filter users who have the permission
    const usersWithPermission = await Promise.all(
      allUsers.map(async (user) => {
        const hasPermission = await permissionService.hasPermission(
          user.id,
          permissionName,
        );
        return hasPermission ? user : null;
      }),
    );

    return usersWithPermission.filter(Boolean) as User[];
  } catch (error) {
    logger.error("Error getting users by permission:", {
      error,
      permissionName,
    });
    throw error;
  }
}

// User search options interface
export interface UserSearchOptions {
  query?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  roles?: string[];
  tenantId?: string;
  cursor?: any;
}

// User interface for service operations
export interface UserData {
  id: string;
  name: string;
  email: string;
  tenantIds?: string[];
  primaryTenantId?: string | null;
  externalId?: string | null;
  externalProvider?: string | null;
  emailVerified: boolean;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class UserService {
  private queryBuilder = getQueryBuilder();

  /**
   * Get user by email
   */
  async getUserByEmail(email: string, tenantId?: string): Promise<User | null> {
    try {
      if (!tenantId) {
        // Get user by email without tenant filter
        const user = await db
          .select()
          .from(users)
          .where(eq(users.email, email))
          .limit(1)
          .then((rows) => rows[0] || null);

        return user;
      }

      // Get user by email with tenant filter
      const results = await db
        .select({
          user: users,
        })
        .from(users)
        .innerJoin(
          userTenants,
          and(
            eq(users.id, userTenants.userId),
            eq(userTenants.tenantId, tenantId),
            eq(userTenants.status, "active"),
          ),
        )
        .where(eq(users.email, email))
        .limit(1);

      if (results.length === 0) {
        return null;
      }

      return results[0].user;
    } catch (error) {
      logger.error("Error getting user by email:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        email,
        tenantId,
      });
      return null;
    }
  }

  /**
   * Get user by ID
   */
  async getUserById(
    userId: string,
  ): Promise<(User & { roles?: string[]; permissions?: string[] }) | null> {
    try {
      // Get user
      const user = await db
        .select()
        .from(users)
        .where(eq(users.id, userId))
        .limit(1)
        .then((rows) => rows[0] || null);

      if (!user) {
        return null;
      }

      // Get user roles
      const userRoleNames = await permissionService.getUserRoles(userId);

      // Get user permissions
      const userPermissions =
        await permissionService.getUserPermissions(userId);

      return {
        ...user,
        roles: userRoleNames,
        permissions: userPermissions,
      };
    } catch (error) {
      logger.error("Error getting user by ID:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
      });
      throw error;
    }
  }

  /**
   * Create a new user
   */
  async createUser(userData: {
    name: string;
    email: string;
    password?: string;
    roles?: string[];
    tenantIds?: string[];
    tenantId?: string;
    primaryTenantId?: string;
    emailVerified?: boolean;
    passwordChangedAt?: Date;
  }): Promise<User | null> {
    try {
      // Check if email is already taken
      const existingUser = await this.getUserByEmail(userData.email);
      if (existingUser) {
        throw new Error("Email already in use");
      }

      // Prepare user data
      const newUserData: NewUser = {
        name: userData.name,
        email: userData.email,
        emailVerified: userData.emailVerified || false,
        passwordChangedAt: userData.passwordChangedAt || new Date(),
      };

      // Add password if provided
      if (userData.password) {
        newUserData.password = await hashPassword(userData.password);
      }

      // Create user
      const result = await db.insert(users).values(newUserData).returning();

      const newUser = result[0];
      if (!newUser) {
        throw new Error("Failed to create user");
      }

      // Handle tenant assignments
      const tenantIds =
        userData.tenantIds || (userData.tenantId ? [userData.tenantId] : []);
      if (tenantIds.length > 0) {
        const primaryTenantId =
          userData.primaryTenantId || userData.tenantId || tenantIds[0];

        for (const tenantId of tenantIds) {
          await this.addUserToTenant(newUser.id, tenantId, {
            isPrimary: tenantId === primaryTenantId,
            status: "active",
          });
        }
      }

      // Assign roles if provided
      if (userData.roles && userData.roles.length > 0) {
        await this.assignRolesToUser(newUser.id, userData.roles);
      }

      return newUser;
    } catch (error) {
      logger.error("Error creating user:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userData: {
          ...userData,
          password: userData.password ? "[REDACTED]" : undefined,
        },
      });
      return null;
    }
  }

  /**
   * Get all users with intelligent caching and optimized queries
   */
  async getAllUsers(options: UserSearchOptions = {}): Promise<{
    users: User[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }> {
    const {
      query,
      page = 1,
      limit = 20,
      sortBy = "createdAt",
      sortOrder = "desc",
      roles: roleFilter,
      tenantId,
    } = options;

    // Create cache key for this specific query
    const cacheKey = `users_list:${JSON.stringify(options)}`;

    return optimizedQuery(
      async () => {
        // Build base query
        let baseQuery = db.select().from(users);

        // Apply tenant filter if provided
        if (tenantId) {
          baseQuery = baseQuery
            .innerJoin(userTenants, eq(users.id, userTenants.userId))
            .where(eq(userTenants.tenantId, tenantId));
        }

        // Apply search filter
        if (query) {
          const searchCondition = or(
            ilike(users.name, `%${query}%`),
            ilike(users.email, `%${query}%`),
          );
          baseQuery = baseQuery.where(searchCondition);
        }

        // Apply role filter
        if (roleFilter && roleFilter.length > 0) {
          baseQuery = baseQuery
            .innerJoin(userRoles, eq(users.id, userRoles.userId))
            .innerJoin(roles, eq(userRoles.roleId, roles.id))
            .where(inArray(roles.name, roleFilter));
        }

        // Get total count for pagination
        const totalQuery = db
          .select({ count: sql<number>`count(*)` })
          .from(users);

        const [totalResult] = await totalQuery;
        const total = totalResult?.count || 0;

        // Apply pagination using optimized method
        const paginatedQuery = await this.queryBuilder.paginate(
          baseQuery,
          page,
          limit,
          "createdAt",
          options.cursor,
        );

        // Apply sorting
        const sortColumn =
          sortBy === "name"
            ? users.name
            : sortBy === "email"
              ? users.email
              : users.createdAt;

        const finalQuery =
          sortOrder === "asc"
            ? paginatedQuery.orderBy(asc(sortColumn))
            : paginatedQuery.orderBy(desc(sortColumn));

        const usersList = await finalQuery;

        // Batch load roles for all users
        const userIds = usersList.map((user) => user.id);
        const userRolesMap = await this.batchLoadUserRoles(userIds);

        // Enhance users with their roles
        const usersWithRoles = usersList.map((user) => ({
          ...user,
          roles: userRolesMap.get(user.id) || [],
        }));

        const totalPages = Math.ceil(total / limit);

        return {
          users: usersWithRoles,
          pagination: {
            page,
            limit,
            total,
            totalPages,
          },
        };
      },
      "SELECT users with pagination and roles",
      [JSON.stringify(options)],
      cacheKey,
      CACHE_TTL,
    );
  }

  /**
   * Batch load user roles efficiently
   */
  private async batchLoadUserRoles(
    userIds: string[],
  ): Promise<Map<string, string[]>> {
    if (userIds.length === 0) return new Map();

    return optimizedQuery(
      async () => {
        const userRolesData = await db
          .select({
            userId: userRoles.userId,
            roleName: roles.name,
          })
          .from(userRoles)
          .innerJoin(roles, eq(userRoles.roleId, roles.id))
          .where(inArray(userRoles.userId, userIds));

        const userRolesMap = new Map<string, string[]>();

        for (const { userId, roleName } of userRolesData) {
          if (!userRolesMap.has(userId)) {
            userRolesMap.set(userId, []);
          }
          userRolesMap.get(userId)!.push(roleName);
        }

        return userRolesMap;
      },
      "SELECT user roles in batch",
      [userIds],
      `user_roles_batch:${userIds.join(",")}`,
    );
  }

  /**
   * Enhanced bulk user creation with intelligent batching
   */
  async bulkCreateUsers(
    usersData: Array<{
      name: string;
      email: string;
      password?: string;
      roles?: string[];
      tenantIds: string[];
      primaryTenantId?: string;
      externalId?: string;
      externalProvider?: string;
    }>,
  ): Promise<{
    success: User[];
    failed: Array<{ email: string; reason: string }>;
    summary: {
      total: number;
      successful: number;
      failed: number;
      duplicates: number;
    };
  }> {
    const results = {
      success: [] as User[],
      failed: [] as Array<{ email: string; reason: string }>,
      summary: {
        total: usersData.length,
        successful: 0,
        failed: 0,
        duplicates: 0,
      },
    };

    // Validate and deduplicate emails
    const emailSet = new Set<string>();
    const validUsers = [];

    for (const userData of usersData) {
      if (emailSet.has(userData.email)) {
        results.failed.push({
          email: userData.email,
          reason: "Duplicate email in batch",
        });
        results.summary.duplicates++;
        continue;
      }

      if (!userData.email || !userData.name) {
        results.failed.push({
          email: userData.email || "unknown",
          reason: "Missing required fields",
        });
        results.summary.failed++;
        continue;
      }

      emailSet.add(userData.email);
      validUsers.push(userData);
    }

    // Check for existing emails in database
    const emails = validUsers.map((u) => u.email);
    const existingUsers = await db
      .select({ email: users.email })
      .from(users)
      .where(inArray(users.email, emails));

    const existingEmails = new Set(existingUsers.map((u) => u.email));

    // Filter out existing users
    const newUsers = validUsers.filter((userData) => {
      if (existingEmails.has(userData.email)) {
        results.failed.push({
          email: userData.email,
          reason: "Email already exists",
        });
        results.summary.duplicates++;
        return false;
      }
      return true;
    });

    // Process users in batches
    const batchSize = 100;

    for (let i = 0; i < newUsers.length; i += batchSize) {
      const batch = newUsers.slice(i, i + batchSize);

      try {
        // Prepare user data for batch insert
        const userInsertData = await Promise.all(
          batch.map(async (userData) => ({
            id: ulid(),
            name: userData.name,
            email: userData.email,
            password: userData.password
              ? await hashPassword(userData.password)
              : null,
            externalId: userData.externalId || null,
            externalProvider: userData.externalProvider || null,
            emailVerified: false,
            active: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          })),
        );

        // Batch insert users
        const createdUsers = await this.queryBuilder.batchInsert(
          users,
          userInsertData,
          batchSize,
        );

        // Process tenant assignments and roles
        for (let j = 0; j < createdUsers.length; j++) {
          const user = createdUsers[j];
          const originalData = batch[j];

          try {
            // Add to tenants if specified
            if (originalData.tenantIds && originalData.tenantIds.length > 0) {
              await this.addUserToTenants(user.id, originalData.tenantIds, {
                primaryTenantId: originalData.primaryTenantId,
              });
            }

            // Assign roles if specified (assign to primary tenant)
            if (
              originalData.roles &&
              originalData.roles.length > 0 &&
              originalData.primaryTenantId
            ) {
              await this.assignRolesToUser(
                user.id,
                originalData.roles,
                originalData.primaryTenantId,
              );
            }

            results.success.push(user);
            results.summary.successful++;
          } catch (error) {
            logger.error("Failed to process user post-creation", {
              userId: user.id,
              email: user.email,
              error: error instanceof Error ? error.message : "Unknown error",
            });

            // Clean up the created user
            await db.delete(users).where(eq(users.id, user.id));

            results.failed.push({
              email: user.email,
              reason: "Failed to assign roles or tenant",
            });
            results.summary.failed++;
          }
        }
      } catch (error) {
        logger.error("Batch user creation failed", {
          batchSize: batch.length,
          error: error instanceof Error ? error.message : "Unknown error",
        });

        // Mark all users in this batch as failed
        batch.forEach((userData) => {
          results.failed.push({
            email: userData.email,
            reason: "Database error during batch creation",
          });
          results.summary.failed++;
        });
      }
    }

    // Clear relevant caches
    await this.clearUserCaches();

    logger.info("Bulk user creation completed", {
      total: results.summary.total,
      successful: results.summary.successful,
      failed: results.summary.failed,
      duplicates: results.summary.duplicates,
    });

    return results;
  }

  /**
   * Enhanced user search with intelligent caching
   */
  async searchUsers(searchOptions: {
    query: string;
    filters?: {
      tenantId?: string;
      roles?: string[];
      active?: boolean;
      emailVerified?: boolean;
    };
    pagination?: {
      page: number;
      limit: number;
    };
    sorting?: {
      field: string;
      order: "asc" | "desc";
    };
  }): Promise<{
    users: User[];
    total: number;
    suggestions: string[];
  }> {
    const {
      query,
      filters = {},
      pagination = { page: 1, limit: 20 },
      sorting,
    } = searchOptions;

    const cacheKey = `user_search:${JSON.stringify(searchOptions)}`;

    return optimizedQuery(
      async () => {
        // Build search query with fuzzy matching
        let searchQuery = db.select().from(users);

        // Apply search conditions
        const searchConditions = [];

        if (query) {
          searchConditions.push(
            or(
              ilike(users.name, `%${query}%`),
              ilike(users.email, `%${query}%`),
              // Add fuzzy search capabilities
              sql`similarity(${users.name}, ${query}) > 0.3`,
              sql`similarity(${users.email}, ${query}) > 0.3`,
            ),
          );
        }

        // Apply filters
        if (filters.tenantId) {
          searchQuery = searchQuery
            .innerJoin(userTenants, eq(users.id, userTenants.userId))
            .where(eq(userTenants.tenantId, filters.tenantId));
        }

        if (filters.roles && filters.roles.length > 0) {
          searchQuery = searchQuery
            .innerJoin(userRoles, eq(users.id, userRoles.userId))
            .innerJoin(roles, eq(userRoles.roleId, roles.id))
            .where(inArray(roles.name, filters.roles));
        }

        if (filters.active !== undefined) {
          searchConditions.push(eq(users.active, filters.active));
        }

        if (filters.emailVerified !== undefined) {
          searchConditions.push(eq(users.emailVerified, filters.emailVerified));
        }

        if (searchConditions.length > 0) {
          searchQuery = searchQuery.where(and(...searchConditions));
        }

        // Apply sorting
        if (sorting) {
          const sortColumn =
            sorting.field === "name"
              ? users.name
              : sorting.field === "email"
                ? users.email
                : users.createdAt;

          searchQuery =
            sorting.order === "asc"
              ? searchQuery.orderBy(asc(sortColumn))
              : searchQuery.orderBy(desc(sortColumn));
        }

        // Apply pagination
        const offset = (pagination.page - 1) * pagination.limit;
        const paginatedQuery = searchQuery
          .limit(pagination.limit)
          .offset(offset);

        const [userResults, totalCount] = await Promise.all([
          paginatedQuery,
          this.getUserSearchCount(searchOptions),
        ]);

        // Generate search suggestions
        const suggestions = await this.generateSearchSuggestions(query);

        return {
          users: userResults,
          total: totalCount,
          suggestions,
        };
      },
      "User search query",
      [JSON.stringify(searchOptions)],
      cacheKey,
      60, // Cache for 1 minute for search results
    );
  }

  /**
   * Get search result count efficiently
   */
  private async getUserSearchCount(searchOptions: any): Promise<number> {
    const countQuery = db.select({ count: sql<number>`count(*)` }).from(users);

    // Apply same filters as search query
    // (Implementation would mirror the search logic)

    const [result] = await countQuery;
    return result?.count || 0;
  }

  /**
   * Generate intelligent search suggestions
   */
  private async generateSearchSuggestions(query: string): Promise<string[]> {
    if (!query || query.length < 2) return [];

    const cacheKey = `search_suggestions:${query}`;

    return optimizedQuery(
      async () => {
        // Get similar names and emails
        const suggestions = await db
          .select({
            name: users.name,
            email: users.email,
          })
          .from(users)
          .where(
            or(
              sql`${users.name} ILIKE ${`%${query}%`}`,
              sql`${users.email} ILIKE ${`%${query}%`}`,
            ),
          )
          .limit(10);

        const suggestionSet = new Set<string>();

        suggestions.forEach(({ name, email }) => {
          if (name.toLowerCase().includes(query.toLowerCase())) {
            suggestionSet.add(name);
          }
          if (email.toLowerCase().includes(query.toLowerCase())) {
            suggestionSet.add(email.split("@")[0]); // Add username part
          }
        });

        return Array.from(suggestionSet).slice(0, 5);
      },
      "Generate search suggestions",
      [query],
      cacheKey,
      300, // Cache suggestions for 5 minutes
    );
  }

  /**
   * Enhanced role assignment with batch operations
   */
  private async assignRolesToUser(
    userId: string,
    roleNames: string[],
    tenantId?: string,
  ): Promise<void> {
    if (roleNames.length === 0) return;

    // Get roles by names
    const roleQuery = db
      .select()
      .from(roles)
      .where(inArray(roles.name, roleNames));

    if (tenantId) {
      roleQuery.where(eq(roles.tenantId, tenantId));
    }

    const rolesList = await roleQuery;

    if (rolesList.length === 0) {
      throw new Error("No valid roles found");
    }

    // Batch insert role assignments
    const roleAssignments = rolesList.map((role) => ({
      userId,
      roleId: role.id,
    }));

    await this.queryBuilder.batchInsert(userRoles, roleAssignments);

    // Clear user permission cache
    await clearUserPermissionCache(userId, tenantId);
  }

  /**
   * Clear user-related caches
   */
  private async clearUserCaches(): Promise<void> {
    try {
      await Promise.all([
        userCache.invalidateByTag("users"),
        userCache.invalidateByTag("user_search"),
        userCache.invalidateByTag("user_roles"),
      ]);
    } catch (error) {
      logger.warn("Failed to clear user caches", { error });
    }
  }

  /**
   * Get user tenants with attributes
   */
  async getUserTenants(userId: string): Promise<any[]> {
    try {
      // Get user's tenants
      const userTenantsList = await db
        .select({
          tenant: tenants,
          userTenant: userTenants,
        })
        .from(userTenants)
        .innerJoin(tenants, eq(userTenants.tenantId, tenants.id))
        .where(eq(userTenants.userId, userId));

      return userTenantsList.map((ut) => ({
        id: ut.tenant.id,
        name: ut.tenant.name,
        domain: ut.tenant.domain,
        status: ut.tenant.status,
        isPrimary: ut.userTenant.isPrimary,
        displayName: ut.userTenant.displayName,
        description: ut.userTenant.description,
        color: ut.userTenant.color,
        icon: ut.userTenant.icon,
        order: ut.userTenant.order,
        attributes: ut.userTenant.attributes || {},
        userStatus: ut.userTenant.status,
        createdAt: ut.userTenant.createdAt,
        updatedAt: ut.userTenant.updatedAt,
      }));
    } catch (error) {
      logger.error("Error getting user tenants", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
      });
      return [];
    }
  }

  /**
   * Add user to tenant with attributes
   */
  async addUserToTenant(
    userId: string,
    tenantId: string,
    options: {
      isPrimary?: boolean;
      displayName?: string;
      description?: string;
      color?: string;
      icon?: string;
      order?: number;
      attributes?: Record<string, any>;
      status?: string;
    } = {},
  ): Promise<boolean> {
    try {
      // Check if user exists
      const user = await this.getUserById(userId);
      if (!user) {
        return false;
      }

      // Check if tenant exists
      const tenant = await db
        .select()
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .limit(1)
        .then((rows) => rows[0]);

      if (!tenant) {
        return false;
      }

      // Check if user is already in tenant
      const existingUserTenant = await db
        .select()
        .from(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId),
          ),
        )
        .limit(1);

      if (existingUserTenant.length > 0) {
        // Update existing user-tenant relationship
        await db
          .update(userTenants)
          .set({
            isPrimary:
              options.isPrimary !== undefined
                ? options.isPrimary
                : existingUserTenant[0].isPrimary,
            displayName:
              options.displayName || existingUserTenant[0].displayName,
            description:
              options.description || existingUserTenant[0].description,
            color: options.color || existingUserTenant[0].color,
            icon: options.icon || existingUserTenant[0].icon,
            order:
              options.order !== undefined
                ? options.order
                : existingUserTenant[0].order,
            attributes: options.attributes || existingUserTenant[0].attributes,
            status: options.status || existingUserTenant[0].status,
            updatedAt: new Date(),
          })
          .where(eq(userTenants.id, existingUserTenant[0]!.id));

        return true;
      }

      // If this is the user's first tenant, make it primary by default
      const userTenantsCount = await db
        .select({ count: sql<number>`count(*)` })
        .from(userTenants)
        .where(eq(userTenants.userId, userId));

      const isPrimary =
        options.isPrimary !== undefined
          ? options.isPrimary
          : userTenantsCount[0].count === 0;

      // Add user to tenant
      await db.insert(userTenants).values({
        userId,
        tenantId,
        isPrimary,
        displayName: options.displayName,
        description: options.description,
        color: options.color,
        icon: options.icon,
        order: options.order,
        attributes: options.attributes || {},
        status: options.status || "active",
      });

      // If this tenant is set as primary, update other tenants
      if (isPrimary) {
        await db
          .update(userTenants)
          .set({ isPrimary: false })
          .where(
            and(
              eq(userTenants.userId, userId),
              ne(userTenants.tenantId, tenantId),
            ),
          );
      }

      return true;
    } catch (error) {
      logger.error("Error adding user to tenant", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId,
      });
      return false;
    }
  }

  /**
   * Update user tenant attributes
   */
  async updateUserTenantAttributes(
    userId: string,
    tenantId: string,
    attributes: Record<string, any>,
  ): Promise<boolean> {
    try {
      // Check if user-tenant relationship exists
      const existingUserTenant = await db
        .select()
        .from(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId),
          ),
        )
        .limit(1);

      if (existingUserTenant.length === 0) {
        return false;
      }

      // Get current attributes
      const currentAttributes = existingUserTenant[0].attributes || {};

      // Merge attributes
      const updatedAttributes = {
        ...currentAttributes,
        ...attributes,
      };

      // Update user-tenant relationship
      await db
        .update(userTenants)
        .set({
          attributes: updatedAttributes,
          updatedAt: new Date(),
        })
        .where(eq(userTenants.id, existingUserTenant[0]!.id));

      return true;
    } catch (error) {
      logger.error("Error updating user tenant attributes", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId,
      });
      return false;
    }
  }

  /**
   * Get user tenant attributes
   */
  async getUserTenantAttributes(
    userId: string,
    tenantId: string,
  ): Promise<Record<string, any> | null> {
    try {
      // Get user-tenant relationship
      const userTenant = await db
        .select()
        .from(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId),
          ),
        )
        .limit(1)
        .then((rows) => rows[0] || null);

      if (!userTenant) {
        return null;
      }

      return userTenant.attributes || {};
    } catch (error) {
      logger.error("Error getting user tenant attributes", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId,
      });
      return null;
    }
  }

  /**
   * Update user tenant status
   */
  async updateUserTenantStatus(
    userId: string,
    tenantId: string,
    status: string,
  ): Promise<boolean> {
    try {
      // Check if user-tenant relationship exists
      const existingUserTenant = await db
        .select()
        .from(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId),
          ),
        )
        .limit(1);

      if (existingUserTenant.length === 0) {
        return false;
      }

      // Update user-tenant relationship
      await db
        .update(userTenants)
        .set({
          status,
          updatedAt: new Date(),
        })
        .where(eq(userTenants.id, existingUserTenant[0]!.id));

      return true;
    } catch (error) {
      logger.error("Error updating user tenant status", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId,
      });
      return false;
    }
  }

  /**
   * Get all tenants for a user
   */
  async getUserTenants(
    userId: string,
  ): Promise<{ tenantId: string; isPrimary: boolean }[]> {
    try {
      const result = await db
        .select({
          tenantId: userTenants.tenantId,
          isPrimary: userTenants.isPrimary,
        })
        .from(userTenants)
        .where(eq(userTenants.userId, userId));

      return result;
    } catch (error) {
      logger.error("Error getting user tenants", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
      });
      return [];
    }
  }

  /**
   * Update a user
   */
  async updateUser(
    id: string,
    data: Partial<Omit<any, "createdAt" | "updatedAt">> & { roles?: string[] },
  ): Promise<User | null> {
    try {
      // Check if user exists
      const existingUser = await this.getUserById(id);
      if (!existingUser) {
        throw new Error("User not found");
      }

      // Prepare update data
      const updateData: Partial<typeof users.$inferInsert> = {
        updatedAt: new Date(),
      };

      if (data.name !== undefined) {
        updateData.name = data.name;
      }

      if (data.email !== undefined) {
        // Check if email is already taken by another user
        const emailExists = await db
          .select()
          .from(users)
          .where(and(eq(users.email, data.email), ne(users.id, id)))
          .limit(1);

        if (emailExists.length > 0) {
          throw new Error("Email already in use");
        }

        updateData.email = data.email;
      }

      if (data.password !== undefined) {
        updateData.password = await hashPassword(data.password);
        updateData.passwordChangedAt = new Date();
      }

      if (data.active !== undefined) {
        updateData.active = data.active;
      }

      if (data.emailVerified !== undefined) {
        updateData.emailVerified = data.emailVerified;
      }

      if (data.externalId !== undefined) {
        updateData.externalId = data.externalId;
      }

      if (data.externalProvider !== undefined) {
        updateData.externalProvider = data.externalProvider;
      }

      // Update user
      const updatedUser = await db
        .update(users)
        .set(updateData)
        .where(eq(users.id, id))
        .returning();

      if (!updatedUser || updatedUser.length === 0) {
        return null;
      }

      // Update roles if provided
      if (data.roles && Array.isArray(data.roles)) {
        await this.syncUserRoles(id, data.roles);
      }

      // Get updated user with roles
      return await this.getUserById(id);
    } catch (error) {
      logger.error("Error updating user:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId: id,
        data,
      });
      throw error;
    }
  }

  // Helper method to sync user roles
  async syncUserRoles(userId: string, roleNames: string[]): Promise<void> {
    try {
      // Get role IDs for the provided role names
      const roleRecords = await db
        .select()
        .from(roles)
        .where(inArray(roles.name, roleNames));

      const roleIds = roleRecords.map((role) => role.id);

      // Get current user roles
      const currentUserRoles = await db
        .select()
        .from(userRoles)
        .where(eq(userRoles.userId, userId));

      const currentRoleIds = currentUserRoles.map((ur) => ur.roleId);

      // Roles to add (in roleIds but not in currentRoleIds)
      const rolesToAdd = roleIds.filter((id) => !currentRoleIds.includes(id));

      // Roles to remove (in currentRoleIds but not in roleIds)
      const rolesToRemove = currentRoleIds.filter(
        (id) => !roleIds.includes(id),
      );

      // Add new roles
      if (rolesToAdd.length > 0) {
        for (const roleId of rolesToAdd) {
          await db.insert(userRoles).values({
            userId,
            roleId,
            grantedAt: new Date(),
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
      }

      // Remove roles
      if (rolesToRemove.length > 0) {
        await db
          .delete(userRoles)
          .where(
            and(
              eq(userRoles.userId, userId),
              inArray(userRoles.roleId, rolesToRemove),
            ),
          );
      }

      // Clear role cache
      await clearUserRolesCache(userId);
    } catch (error) {
      logger.error("Error syncing user roles:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        roleNames,
      });
      throw error;
    }
  }

  /**
   * Bulk update users
   */
  async bulkUpdateUsers(
    updates: Array<{
      id: string;
      data: Partial<Omit<any, "createdAt" | "updatedAt">> & {
        roles?: string[];
      };
    }>,
  ): Promise<{
    success: any[];
    failed: Array<{ id: string; reason: string }>;
  }> {
    const results = {
      success: [] as any[],
      failed: [] as Array<{ id: string; reason: string }>,
    };

    for (const update of updates) {
      try {
        const updatedUser = await this.updateUser(update.id, update.data);
        if (updatedUser) {
          results.success.push(updatedUser);
        } else {
          results.failed.push({ id: update.id, reason: "User not found" });
        }
      } catch (error) {
        results.failed.push({
          id: update.id,
          reason: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    return results;
  }

  /**
   * Delete a user
   */
  async deleteUser(id: string): Promise<boolean> {
    try {
      // Check if user exists
      const existingUser = await getUserById(id);
      if (!existingUser) {
        throw new Error("User not found");
      }

      // Delete user
      const result = await db.delete(users).where(eq(users.id, id)).returning();

      // Clear permission cache
      await clearUserPermissionCache(id);
      await clearUserRolesCache(id);

      return result.length > 0;
    } catch (error) {
      logger.error("Error deleting user:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId: id,
      });
      throw error;
    }
  }

  /**
   * Bulk delete users
   */
  async bulkDeleteUsers(ids: string[]): Promise<{
    success: string[];
    failed: Array<{ id: string; reason: string }>;
  }> {
    const results = {
      success: [] as string[],
      failed: [] as Array<{ id: string; reason: string }>,
    };

    for (const id of ids) {
      try {
        const success = await this.deleteUser(id);
        if (success) {
          results.success.push(id);
        } else {
          results.failed.push({ id, reason: "User not found" });
        }
      } catch (error) {
        results.failed.push({
          id,
          reason: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    return results;
  }

  /**
   * Verify password
   */
  async verifyPassword(
    email: string,
    password: string,
    tenantId?: string,
  ): Promise<boolean> {
    try {
      const user = await this.getUserByEmail(email, tenantId);
      if (!user || !user.password) {
        return false;
      }

      return await compare(password, user.password);
    } catch (error) {
      logger.error("Error verifying password", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        email,
      });
      return false;
    }
  }

  /**
   * Verify credentials and return user
   */
  async verifyCredentials(
    email: string,
    password: string,
    tenantId?: string,
  ): Promise<User | null> {
    try {
      const user = await this.getUserByEmail(email, tenantId);
      if (!user || !user.password) {
        return null;
      }

      const isValid = await compare(password, user.password);
      if (!isValid) {
        return null;
      }

      return user;
    } catch (error) {
      logger.error("Error verifying credentials", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        email,
      });
      return null;
    }
  }

  /**
   * Assign role to user
   */
  async assignRoleToUser(userId: string, roleId: string): Promise<boolean> {
    try {
      // Check if user exists
      const user = await this.getUserById(userId);
      if (!user) {
        return false;
      }

      // Check if role exists
      const role = await db
        .select()
        .from(roles)
        .where(eq(roles.id, roleId))
        .limit(1)
        .then((rows) => rows[0]);

      if (!role) {
        return false;
      }

      // Check if user already has this role
      const existingRole = await db
        .select()
        .from(userRoles)
        .where(and(eq(userRoles.userId, userId), eq(userRoles.roleId, roleId)))
        .limit(1);

      if (existingRole.length > 0) {
        return true; // User already has this role
      }

      // Assign role
      await db.insert(userRoles).values({
        userId,
        roleId,
      });

      // Clear permission cache
      clearUserPermissionCache(userId);

      return true;
    } catch (error) {
      logger.error("Error assigning role to user", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        roleId,
      });
      return false;
    }
  }

  /**
   * Remove role from user
   */
  async removeRoleFromUser(userId: string, roleId: string): Promise<boolean> {
    try {
      // Delete user role
      await db
        .delete(userRoles)
        .where(and(eq(userRoles.userId, userId), eq(userRoles.roleId, roleId)));

      // Clear permission cache
      clearUserPermissionCache(userId);

      return true;
    } catch (error) {
      logger.error("Error removing role from user", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        roleId,
      });
      return false;
    }
  }

  /**
   * Get user roles
   */
  async getUserRoles(userId: string): Promise<string[]> {
    try {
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
    } catch (error) {
      logger.error("Error getting user roles:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
      });
      return [];
    }
  }

  /**
   * Get users by role
   */
  async getUsersByRole(roleId: string, tenantId?: string) {
    try {
      let query = db
        .select({
          user: users,
        })
        .from(userRoles)
        .innerJoin(users, eq(userRoles.userId, users.id))
        .where(eq(userRoles.roleId, roleId));

      if (tenantId !== undefined) {
        query = query.where(eq(users.tenantId, tenantId));
      }

      const result = await query;

      return result.map((entry) => entry.user);
    } catch (error) {
      logger.error("Error getting users by role", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        roleId,
        tenantId,
      });
      return [];
    }
  }

  /**
   * Get user permissions
   */
  async getUserPermissions(
    userId: string,
  ): Promise<{ id: string; name: string }[]> {
    try {
      // Get direct user permissions
      const directPermissions = await db
        .select({
          id: permissions.id,
          name: permissions.name,
        })
        .from(userPermissions)
        .innerJoin(
          permissions,
          eq(userPermissions.permissionId, permissions.id),
        )
        .where(eq(userPermissions.userId, userId));

      // Get role-based permissions
      const rolePermissions = await db
        .select({
          id: permissions.id,
          name: permissions.name,
        })
        .from(userRoles)
        .innerJoin(
          rolePermissions,
          eq(userRoles.roleId, rolePermissions.roleId),
        )
        .innerJoin(
          permissions,
          eq(rolePermissions.permissionId, permissions.id),
        )
        .where(eq(userRoles.userId, userId));

      // Combine and deduplicate permissions
      const allPermissions = [...directPermissions, ...rolePermissions];
      const uniquePermissions = allPermissions.filter(
        (permission, index, self) =>
          index === self.findIndex((p) => p.id === permission.id),
      );

      return uniquePermissions;
    } catch (error) {
      logger.error("Error getting user permissions", {
        error: error instanceof Error ? error.message : "Unknown error",
        userId,
      });

      return [];
    }
  }

  /**
   * Update user profile
   */
  async updateUserProfile(
    userId: string,
    data: {
      name?: string;
      email?: string;
      avatarUrl?: string;
      title?: string;
      bio?: string;
      phone?: string;
      location?: string;
      socialLinks?: Record<string, string>;
      skills?: string[];
    },
  ): Promise<User | null> {
    try {
      // Prepare update data
      const updateData: any = {};
      if (data.name !== undefined) updateData.name = data.name;
      if (data.email !== undefined) updateData.email = data.email;
      if (data.avatarUrl !== undefined) updateData.avatarUrl = data.avatarUrl;
      if (data.title !== undefined) updateData.title = data.title;
      if (data.bio !== undefined) updateData.bio = data.bio;
      if (data.phone !== undefined) updateData.phone = data.phone;
      if (data.location !== undefined) updateData.location = data.location;
      if (data.socialLinks !== undefined)
        updateData.socialLinks = data.socialLinks;
      if (data.skills !== undefined) updateData.skills = data.skills;

      // Update user
      const [updatedUser] = await db
        .update(users)
        .set({
          ...updateData,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId))
        .returning();

      if (!updatedUser) {
        return null;
      }

      // Get user tenants
      const userTenantsList = await db
        .select({
          tenantId: userTenants.tenantId,
          isPrimary: userTenants.isPrimary,
        })
        .from(userTenants)
        .where(eq(userTenants.userId, userId));

      const tenantIds = userTenantsList.map((ut) => ut.tenantId);
      const primaryTenantId =
        userTenantsList.find((ut) => ut.isPrimary)?.tenantId || null;

      // Get user roles
      const userRoleNames = await permissionService.getUserRoles(userId);

      // Get user permissions
      const userPermissions =
        await permissionService.getUserPermissions(userId);

      return {
        ...updatedUser,
        tenantIds,
        primaryTenantId,
        roles: userRoleNames,
        permissions: userPermissions,
      };
    } catch (error) {
      logger.error("Error updating user profile", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
      });
      return null;
    }
  }

  /**
   * Update user tenant settings
   */
  async updateUserTenantSettings(
    userId: string,
    tenantId: string,
    data: {
      displayName?: string;
      description?: string;
      color?: string;
      icon?: string;
      order?: number;
    },
  ): Promise<boolean> {
    try {
      // Check if user belongs to tenant
      const belongsToTenant = await db
        .select()
        .from(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId),
          ),
        )
        .limit(1);

      if (belongsToTenant.length === 0) {
        return false; // User doesn't belong to this tenant
      }

      // Prepare update data
      const updateData: any = {};
      if (data.displayName !== undefined)
        updateData.displayName = data.displayName;
      if (data.description !== undefined)
        updateData.description = data.description;
      if (data.color !== undefined) updateData.color = data.color;
      if (data.icon !== undefined) updateData.icon = data.icon;
      if (data.order !== undefined) updateData.order = data.order;

      // Update user tenant settings
      await db
        .update(userTenants)
        .set(updateData)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId),
          ),
        );

      return true;
    } catch (error) {
      logger.error("Error updating user tenant settings", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId,
      });
      return false;
    }
  }

  /**
   * Get user tenant settings
   */
  async getUserTenantSettings(
    userId: string,
    tenantId: string,
  ): Promise<any | null> {
    try {
      const result = await db
        .select()
        .from(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId),
          ),
        )
        .limit(1);

      if (result.length === 0) {
        return null;
      }

      return result[0];
    } catch (error) {
      logger.error("Error getting user tenant settings", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId,
      });
      return null;
    }
  }

  /**
   * Get user tenants with settings
   */
  async getUserTenantsWithSettings(userId: string): Promise<any[]> {
    try {
      // Get user tenants with settings
      const userTenantsList = await db
        .select({
          tenantId: userTenants.tenantId,
          isPrimary: userTenants.isPrimary,
          displayName: userTenants.displayName,
          description: userTenants.description,
          color: userTenants.color,
          icon: userTenants.icon,
          order: userTenants.order,
        })
        .from(userTenants)
        .where(eq(userTenants.userId, userId));

      // Get tenant details
      const tenantDetails = await Promise.all(
        userTenantsList.map(async (ut) => {
          const tenant = await db
            .select()
            .from(tenants)
            .where(eq(tenants.id, ut.tenantId))
            .limit(1);

          if (tenant.length === 0) {
            return null;
          }

          return {
            id: tenant[0].id,
            name: tenant[0].name,
            domain: tenant[0].domain,
            status: tenant[0].status,
            settings: tenant[0].settings,
            displayName: ut.displayName || tenant[0].name,
            description: ut.description || null,
            color: ut.color || null,
            icon: ut.icon || null,
            order: ut.order || 0,
            isPrimary: ut.isPrimary,
          };
        }),
      );

      return tenantDetails.filter(Boolean) as any[];
    } catch (error) {
      logger.error("Error getting user tenants with settings", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
      });
      return [];
    }
  }

  /**
   * Get all tenants for a user with detailed information
   */
  async getUserTenantsDetailed(userId: string): Promise<
    {
      tenantId: string;
      isPrimary: boolean;
      displayName?: string;
      description?: string;
      color?: string;
      icon?: string;
      order: number;
      status: string;
      attributes: Record<string, any>;
      tenant: {
        id: string;
        name: string;
        domain: string;
        status: string;
        tier?: string;
        plan?: string;
        industry?: string;
        size?: string;
        region?: string;
      };
    }[]
  > {
    try {
      const result = await db
        .select({
          tenantId: userTenants.tenantId,
          isPrimary: userTenants.isPrimary,
          displayName: userTenants.displayName,
          description: userTenants.description,
          color: userTenants.color,
          icon: userTenants.icon,
          order: userTenants.order,
          status: userTenants.status,
          attributes: userTenants.attributes,
          tenant: {
            id: tenants.id,
            name: tenants.name,
            domain: tenants.domain,
            status: tenants.status,
            tier: tenants.tier,
            plan: tenants.plan,
            industry: tenants.industry,
            size: tenants.size,
            region: tenants.region,
          },
        })
        .from(userTenants)
        .innerJoin(tenants, eq(userTenants.tenantId, tenants.id))
        .where(eq(userTenants.userId, userId))
        .orderBy(asc(userTenants.order), asc(tenants.name));

      return result;
    } catch (error) {
      logger.error("Error getting user tenants detailed:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
      });
      return [];
    }
  }

  /**
   * Add user to multiple tenants
   */
  async addUserToTenants(
    userId: string,
    tenantIds: string[],
    options: {
      primaryTenantId?: string;
      displayNames?: Record<string, string>;
      descriptions?: Record<string, string>;
      colors?: Record<string, string>;
      icons?: Record<string, string>;
      orders?: Record<string, number>;
      attributes?: Record<string, Record<string, any>>;
      status?: string;
    } = {},
  ): Promise<{
    success: string[];
    failed: Array<{ tenantId: string; reason: string }>;
  }> {
    const success: string[] = [];
    const failed: Array<{ tenantId: string; reason: string }> = [];

    for (const tenantId of tenantIds) {
      try {
        const userTenantOptions = {
          isPrimary: options.primaryTenantId === tenantId,
          displayName: options.displayNames?.[tenantId],
          description: options.descriptions?.[tenantId],
          color: options.colors?.[tenantId],
          icon: options.icons?.[tenantId],
          order: options.orders?.[tenantId] || 0,
          attributes: options.attributes?.[tenantId] || {},
          status: options.status || "active",
        };

        const added = await this.addUserToTenant(
          userId,
          tenantId,
          userTenantOptions,
        );
        if (added) {
          success.push(tenantId);
        } else {
          failed.push({ tenantId, reason: "Failed to add user to tenant" });
        }
      } catch (error) {
        failed.push({
          tenantId,
          reason: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    return { success, failed };
  }

  /**
   * Remove user from multiple tenants
   */
  async removeUserFromTenants(
    userId: string,
    tenantIds: string[],
  ): Promise<{
    success: string[];
    failed: Array<{ tenantId: string; reason: string }>;
  }> {
    const success: string[] = [];
    const failed: Array<{ tenantId: string; reason: string }> = [];

    for (const tenantId of tenantIds) {
      try {
        // First get the user-tenant record to delete
        const userTenantRecord = await db
          .select()
          .from(userTenants)
          .where(
            and(
              eq(userTenants.userId, userId),
              eq(userTenants.tenantId, tenantId),
            ),
          )
          .limit(1);

        if (userTenantRecord.length === 0) {
          failed.push({ tenantId, reason: "User not found in tenant" });
          continue;
        }

        const removed = await db
          .delete(userTenants)
          .where(eq(userTenants.id, userTenantRecord[0]!.id))
          .returning();

        if (removed.length > 0) {
          success.push(tenantId);
        } else {
          failed.push({ tenantId, reason: "User not found in tenant" });
        }
      } catch (error) {
        failed.push({
          tenantId,
          reason: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    return { success, failed };
  }

  /**
   * Update user's primary tenant
   */
  async setPrimaryTenant(userId: string, tenantId: string): Promise<boolean> {
    try {
      // First, remove primary flag from all user's tenants
      await db
        .update(userTenants)
        .set({ isPrimary: false })
        .where(eq(userTenants.userId, userId));

      // Then set the specified tenant as primary
      const result = await db
        .update(userTenants)
        .set({ isPrimary: true })
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId),
          ),
        )
        .returning();

      return result.length > 0;
    } catch (error) {
      logger.error("Error setting primary tenant:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId,
      });
      return false;
    }
  }

  /**
   * Get users by tenant with pagination
   */
  async getUsersByTenant(
    tenantId: string,
    options: {
      page?: number;
      limit?: number;
      status?: string;
      search?: string;
    } = {},
  ): Promise<{
    users: User[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }> {
    try {
      const page = options.page || 1;
      const limit = options.limit || 20;
      const offset = (page - 1) * limit;

      // Build query conditions
      const conditions = [eq(userTenants.tenantId, tenantId)];

      if (options.status) {
        conditions.push(eq(userTenants.status, options.status));
      }

      // Get total count
      const countResult = await db
        .select({ count: sql<number>`count(*)` })
        .from(userTenants)
        .innerJoin(users, eq(userTenants.userId, users.id))
        .where(and(...conditions));

      const total = countResult[0]?.count || 0;

      // Get users with pagination
      let query = db
        .select({
          user: users,
          userTenant: {
            isPrimary: userTenants.isPrimary,
            displayName: userTenants.displayName,
            status: userTenants.status,
            order: userTenants.order,
          },
        })
        .from(userTenants)
        .innerJoin(users, eq(userTenants.userId, users.id))
        .where(and(...conditions))
        .orderBy(asc(userTenants.order), asc(users.name))
        .limit(limit)
        .offset(offset);

      // Add search filter if provided
      if (options.search) {
        query = query.where(
          or(
            like(users.name, `%${options.search}%`),
            like(users.email, `%${options.search}%`),
          ),
        );
      }

      const results = await query;

      return {
        users: results.map((r) => r.user),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      logger.error("Error getting users by tenant:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
        options,
      });
      return {
        users: [],
        pagination: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
        },
      };
    }
  }
}
