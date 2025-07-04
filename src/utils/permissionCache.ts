/**
 * Permission Cache Utility
 *
 * This utility provides caching functionality for user permissions
 * to reduce database queries, similar to Spatie's Laravel Permission.
 * Improved with better error handling, performance, and resilience.
 */

import { env } from "../config/env";
import { logger } from "./observability";
import { formatTenantResource } from "./tenantUtils";
import { getCache } from "./cache";

// Cache key prefix
const PERMISSION_CACHE_PREFIX = "user_permissions:";
const ROLE_CACHE_PREFIX = "user_roles:";
const TENANT_PERMISSIONS_PREFIX = "tenant_permissions:";
const PERMISSION_CHECK_PREFIX = "permission_check:";
const ROLE_CHECK_PREFIX = "role_check:";

// Cache TTL in seconds (default: 1 hour)
const CACHE_TTL = env.PERMISSION_CACHE_TTL || 3600;
// 5 minutes for individual permission checks
const PERMISSION_CHECK_TTL = 300;

// Local memory cache as a fallback when Redis is unavailable
interface MemoryCache<T> {
  value: T;
  expiresAt: number;
}

// In-memory cache for permissions and roles
const memoryPermissionsCache = new Map<string, MemoryCache<string[]>>();
const memoryRolesCache = new Map<string, MemoryCache<string[]>>();
const memoryPermissionCheckCache = new Map<string, MemoryCache<boolean>>();
const memoryRoleCheckCache = new Map<string, MemoryCache<boolean>>();

/**
 * Clean up expired entries from memory cache
 */
const cleanupMemoryCache = () => {
  const now = Date.now();

  // Clean up permissions cache
  for (const [key, cache] of memoryPermissionsCache.entries()) {
    if (cache.expiresAt <= now) {
      memoryPermissionsCache.delete(key);
    }
  }

  // Clean up roles cache
  for (const [key, cache] of memoryRolesCache.entries()) {
    if (cache.expiresAt <= now) {
      memoryRolesCache.delete(key);
    }
  }

  // Clean up permission check cache
  for (const [key, cache] of memoryPermissionCheckCache.entries()) {
    if (cache.expiresAt <= now) {
      memoryPermissionCheckCache.delete(key);
    }
  }

  // Clean up role check cache
  for (const [key, cache] of memoryRoleCheckCache.entries()) {
    if (cache.expiresAt <= now) {
      memoryRoleCheckCache.delete(key);
    }
  }
};

// Set up periodic cleanup every minute
setInterval(cleanupMemoryCache, 60 * 1000);

/**
 * Get Redis client
 */
async function getRedisClient() {
  if (global.redisClient) {
    try {
      // Check if Redis is actually working with a ping
      await global.redisClient.ping();
      return global.redisClient;
    } catch (error) {
      logger.warn("Redis client failed ping check", {
        error: error instanceof Error ? error.message : "Unknown error",
      });
      return null;
    }
  }

  return null;
}

/**
 * Format cache key with tenant
 */
function formatCacheKey(
  prefix: string,
  userId: string,
  tenantId?: string,
): string {
  return tenantId ? `${prefix}${tenantId}:${userId}` : `${prefix}${userId}`;
}

/**
 * Format permission check cache key
 */
function formatPermissionCheckKey(
  userId: string,
  permissionName: string,
  tenantId?: string,
): string {
  return tenantId
    ? `${PERMISSION_CHECK_PREFIX}${tenantId}:${userId}:${permissionName}`
    : `${PERMISSION_CHECK_PREFIX}${userId}:${permissionName}`;
}

/**
 * Format role check cache key
 */
function formatRoleCheckKey(
  userId: string,
  roleName: string,
  tenantId?: string,
): string {
  return tenantId
    ? `${ROLE_CHECK_PREFIX}${tenantId}:${userId}:${roleName}`
    : `${ROLE_CHECK_PREFIX}${userId}:${roleName}`;
}

/**
 * Cache user permissions
 */
export async function cacheUserPermissions(
  userId: string,
  tenantId: string | undefined,
  permissions: string[],
  ttl: number = CACHE_TTL,
): Promise<boolean> {
  const cacheKey = formatCacheKey(PERMISSION_CACHE_PREFIX, userId, tenantId);

  try {
    // Try to use Redis if available
    const client = await getRedisClient();
    if (client) {
      await client.set(cacheKey, JSON.stringify(permissions), { EX: ttl });
    }

    // Always update memory cache regardless of Redis status
    memoryPermissionsCache.set(cacheKey, {
      value: permissions,
      expiresAt: Date.now() + ttl * 1000,
    });

    return true;
  } catch (error) {
    logger.error("Failed to cache user permissions", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      tenantId,
    });

    // Still try to update memory cache even if Redis fails
    try {
      memoryPermissionsCache.set(cacheKey, {
        value: permissions,
        expiresAt: Date.now() + ttl * 1000,
      });
    } catch (memError) {
      // If even memory cache fails, just log it
      logger.error("Failed to update memory cache for permissions", {
        error: memError instanceof Error ? memError.message : "Unknown error",
        userId,
        tenantId,
      });
    }

    return false;
  }
}

/**
 * Cache user roles
 */
export async function cacheUserRoles(
  userId: string,
  roles: string[],
  tenantId?: string,
  ttl: number = CACHE_TTL,
): Promise<boolean> {
  try {
    const client = await getRedisClient();
    const key = formatCacheKey(ROLE_CACHE_PREFIX, userId, tenantId);

    // Store in Redis if available
    if (client) {
      await client.set(key, JSON.stringify(roles), { EX: ttl });
    }

    // Always store in memory cache as fallback
    memoryRolesCache.set(key, {
      value: roles,
      expiresAt: Date.now() + ttl * 1000,
    });

    return true;
  } catch (error) {
    logger.error("Error caching user roles", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      tenantId,
    });

    // Still try to update memory cache even if Redis fails
    try {
      const key = formatCacheKey(ROLE_CACHE_PREFIX, userId, tenantId);
      memoryRolesCache.set(key, {
        value: roles,
        expiresAt: Date.now() + ttl * 1000,
      });
    } catch (memError) {
      // If even memory cache fails, just log it
      logger.error("Failed to update memory cache for roles", {
        error: memError instanceof Error ? memError.message : "Unknown error",
        userId,
        tenantId,
      });
    }

    return false;
  }
}

/**
 * Get cached user permissions
 */
export async function getCachedUserPermissions(
  userId: string,
  tenantId: string | undefined,
): Promise<string[] | null> {
  const cacheKey = formatCacheKey(PERMISSION_CACHE_PREFIX, userId, tenantId);

  try {
    // Try to use Redis if available
    const client = await getRedisClient();

    if (client) {
      const cachedData = await client.get(cacheKey);

      if (cachedData) {
        try {
          return JSON.parse(cachedData);
        } catch (parseError) {
          logger.error("Failed to parse cached permissions from Redis", {
            error:
              parseError instanceof Error
                ? parseError.message
                : "Unknown error",
            userId,
            tenantId,
          });
          // Continue to check memory cache
        }
      }
    }

    // Check memory cache
    const memCache = memoryPermissionsCache.get(cacheKey);

    if (memCache && memCache.expiresAt > Date.now()) {
      return memCache.value;
    }

    return null;
  } catch (error) {
    logger.error("Failed to get cached user permissions", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      tenantId,
    });

    // Last resort: try memory cache even if there was an error
    try {
      const memCache = memoryPermissionsCache.get(cacheKey);
      if (memCache) {
        return memCache.value;
      }
    } catch (memError) {
      // Ignore memory errors
    }

    return null;
  }
}

/**
 * Get cached user roles from Redis
 */
export async function fetchCachedRoles(
  userId: string,
  tenantId?: string,
): Promise<string[] | null> {
  try {
    const key = formatCacheKey(ROLE_CACHE_PREFIX, userId, tenantId);
    const client = await getRedisClient();

    // Try Redis first
    if (client) {
      const cachedData = await client.get(key);

      if (cachedData) {
        return JSON.parse(cachedData);
      }
    }

    // Fall back to memory cache
    const memoryCache = memoryRolesCache.get(key);
    if (memoryCache && memoryCache.expiresAt > Date.now()) {
      return memoryCache.value;
    }

    return null;
  } catch (error) {
    logger.error("Error getting cached roles:", { error, userId, tenantId });

    // Last resort: try memory cache even if expired
    const key = formatCacheKey(ROLE_CACHE_PREFIX, userId, tenantId);
    const memoryCache = memoryRolesCache.get(key);
    if (memoryCache) {
      return memoryCache.value;
    }

    return null;
  }
}

/**
 * Clear user permissions cache
 */
export async function clearUserPermissionCache(
  userId: string,
  tenantId?: string,
): Promise<boolean> {
  return clearUserPermissionsCache(userId, tenantId);
}

/**
 * Clear user permissions cache (internal implementation)
 */
export async function clearUserPermissionsCache(
  userId: string,
  tenantId?: string,
): Promise<boolean> {
  try {
    const client = await getRedisClient();
    const key = formatCacheKey(PERMISSION_CACHE_PREFIX, userId, tenantId);

    // Clear from Redis if available
    if (client) {
      await client.del(key);
    }

    // Clear from memory cache
    memoryPermissionsCache.delete(key);

    // Also clear any cached permission checks
    clearPermissionChecksForUser(userId, tenantId);

    return true;
  } catch (error) {
    logger.error("Error clearing user permissions cache", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      tenantId,
    });

    // Still try to clear memory cache even if Redis fails
    try {
      const key = formatCacheKey(PERMISSION_CACHE_PREFIX, userId, tenantId);
      memoryPermissionsCache.delete(key);
      clearPermissionChecksForUser(userId, tenantId);
    } catch (memError) {
      logger.error("Failed to clear memory cache for permissions", {
        error: memError instanceof Error ? memError.message : "Unknown error",
        userId,
        tenantId,
      });
    }

    return false;
  }
}

/**
 * Clear all permission checks for a user
 */
function clearPermissionChecksForUser(userId: string, tenantId?: string): void {
  // Clear from memory cache
  for (const key of memoryPermissionCheckCache.keys()) {
    if (key.includes(`${userId}:`)) {
      if (tenantId === undefined || key.includes(`${tenantId}:${userId}:`)) {
        memoryPermissionCheckCache.delete(key);
      }
    }
  }
}

/**
 * Clear user roles cache
 */
export async function clearUserRolesCache(userId: string): Promise<void> {
  try {
    // Clear from memory cache
    const rolePrefix = `${ROLE_CACHE_PREFIX}${userId}`;
    memoryRolesCache.delete(rolePrefix);

    // Clear from Redis if available
    const client = await getRedisClient();
    if (client) {
      // Clear all role keys for this user
      const keys = await client.keys(`${ROLE_CACHE_PREFIX}${userId}*`);
      if (keys.length > 0) {
        await client.del(keys);
      }

      // Also clear permission check results that might depend on roles
      const permCheckKeys = await client.keys(
        `${PERMISSION_CHECK_PREFIX}${userId}:*`,
      );
      if (permCheckKeys.length > 0) {
        await client.del(permCheckKeys);
      }
    }

    // Clear permission checks from memory cache as they might depend on roles
    clearPermissionChecksForUser(userId);

    logger.debug("User roles cache cleared", { userId });
  } catch (error) {
    logger.error("Error clearing user roles cache:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
    });
  }
}

/**
 * Clear tenant permission cache
 */
export async function clearTenantPermissionCache(
  tenantId: string,
): Promise<boolean> {
  try {
    const client = await getRedisClient();

    if (client) {
      // Get all keys for this tenant
      const keys = await client.keys(
        `${TENANT_PERMISSIONS_PREFIX}${tenantId}:*`,
      );

      // Delete all keys
      if (keys.length > 0) {
        await client.del(keys);
      }
    }

    // Clear memory cache for this tenant
    const tenantPrefix = formatTenantResource(tenantId, "permissions:");

    // Create a list of keys to delete
    const keysToDelete: string[] = [];
    for (const key of memoryPermissionsCache.keys()) {
      if (key.startsWith(tenantPrefix)) {
        keysToDelete.push(key);
      }
    }

    // Delete the keys
    for (const key of keysToDelete) {
      memoryPermissionsCache.delete(key);
    }

    return true;
  } catch (error) {
    logger.error("Error clearing tenant permission cache", {
      error: error instanceof Error ? error.message : "Unknown error",
      tenantId,
    });
    return false;
  }
}

/**
 * Cache permission check result
 */
export async function cachePermissionResult(
  userId: string,
  permissionName: string,
  hasPermission: boolean,
  tenantId?: string,
): Promise<void> {
  try {
    const key = formatPermissionCheckKey(userId, permissionName, tenantId);
    const client = await getRedisClient();

    // Store in Redis if available
    if (client) {
      await client.set(key, hasPermission ? "1" : "0", {
        EX: PERMISSION_CHECK_TTL,
      });
    }

    // Store in memory cache
    memoryPermissionCheckCache.set(key, {
      value: hasPermission,
      expiresAt: Date.now() + PERMISSION_CHECK_TTL * 1000,
    });
  } catch (error) {
    logger.error("Error caching permission result:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      permissionName,
      tenantId,
    });
  }
}

/**
 * Check if permission check result is in cache
 */
export async function hasPermissionInCache(
  userId: string,
  permissionName: string,
  tenantId?: string,
): Promise<boolean | undefined> {
  try {
    const key = formatPermissionCheckKey(userId, permissionName, tenantId);

    // Check memory cache first
    const memoryCached = memoryPermissionCheckCache.get(key);
    if (memoryCached && memoryCached.expiresAt > Date.now()) {
      return memoryCached.value;
    }

    // Check Redis if available
    const client = await getRedisClient();
    if (client) {
      const result = await client.get(key);

      if (result !== null) {
        const hasPermission = result === "1";

        // Update memory cache
        memoryPermissionCheckCache.set(key, {
          value: hasPermission,
          expiresAt: Date.now() + PERMISSION_CHECK_TTL * 1000,
        });

        return hasPermission;
      }
    }

    return undefined;
  } catch (error) {
    logger.error("Error checking permission cache:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      permissionName,
      tenantId,
    });
    return undefined;
  }
}

/**
 * Cache role check result
 */
export function cacheRoles(userId: string, roles: string[]): void {
  memoryRolesCache.set(`${ROLE_CACHE_PREFIX}${userId}`, {
    value: roles,
    expiresAt: Date.now() + CACHE_TTL * 1000,
  });
}

/**
 * Get cached roles from memory
 */
export function getMemoryCachedRoles(userId: string): string[] | undefined {
  const cache = memoryRolesCache.get(`${ROLE_CACHE_PREFIX}${userId}`);

  if (!cache || cache.expiresAt < Date.now()) {
    return undefined;
  }

  return cache.value;
}

/**
 * Check if role is in cache
 */
export function hasRoleInCache(
  userId: string,
  roleName: string,
): boolean | undefined {
  const roles = getMemoryCachedRoles(userId);

  if (!roles) {
    return undefined;
  }

  return roles.includes(roleName);
}

/**
 * Clear all permission caches
 */
export async function clearAllPermissionCaches(): Promise<boolean> {
  try {
    const client = await getRedisClient();
    if (!client) {
      // Clear memory cache only
      memoryPermissionsCache.clear();
      memoryRolesCache.clear();
      return true;
    }

    // Clear all permission and role keys
    let cursor = "0";
    do {
      const result = await client.scan(cursor, {
        MATCH: `${PERMISSION_CACHE_PREFIX}*`,
        COUNT: 100,
      });

      cursor = result.cursor;

      if (result.keys.length > 0) {
        await client.del(result.keys.map((key) => key.toString()));
      }
    } while (cursor !== "0");

    cursor = "0";
    do {
      const result = await client.scan(cursor, {
        MATCH: `${ROLE_CACHE_PREFIX}*`,
        COUNT: 100,
      });

      cursor = result.cursor;

      if (result.keys.length > 0) {
        await client.del(result.keys.map((key) => key.toString()));
      }
    } while (cursor !== "0");

    // Clear memory cache
    memoryPermissionsCache.clear();
    memoryRolesCache.clear();

    return true;
  } catch (error) {
    logger.error("Error clearing all permission caches:", { error });

    // Still try to clear memory cache
    memoryPermissionsCache.clear();
    memoryRolesCache.clear();

    return false;
  }
}

/**
 * Clear all permission caches
 * Alias for clearAllPermissionCaches for backward compatibility
 */
export const clearPermissionCache = clearAllPermissionCaches;

/**
 * Get user permissions from cache
 * Alias for getCachedUserPermissions for backward compatibility
 */
export const getUserPermissionsFromCache = getCachedUserPermissions;

/**
 * Cache user permissions
 * Alias for cacheUserPermissions for backward compatibility
 */
export const cachePermissions = cacheUserPermissions;

/**
 * Format permission cache key
 *
 * @param userId User ID
 * @param tenantId Tenant ID
 * @returns Cache key string
 */
function formatPermissionCacheKey(
  userId: string,
  tenantId: string | undefined,
): string {
  return formatTenantResource(tenantId, `permissions:${userId}`);
}

/**
 * Check if user has a specific permission
 *
 * @param userId User ID
 * @param tenantId Tenant ID
 * @param permission Permission to check
 * @returns Boolean indicating if user has permission, or null if cache miss
 */
export async function checkCachedPermission(
  userId: string,
  tenantId: string | undefined,
  permission: string,
): Promise<boolean | null> {
  try {
    const permissions = await getCachedUserPermissions(userId, tenantId);

    if (!permissions) {
      return null;
    }

    // Check for wildcard permission
    if (permissions.includes("*")) {
      return true;
    }

    // Check for exact permission
    if (permissions.includes(permission)) {
      return true;
    }

    // Check for hierarchical permissions (e.g. "users:*" includes "users:read")
    const permissionParts = permission.split(":");

    for (let i = permissionParts.length - 1; i > 0; i--) {
      const parentPermission = [...permissionParts.slice(0, i), "*"].join(":");

      if (permissions.includes(parentPermission)) {
        return true;
      }
    }

    return false;
  } catch (error) {
    logger.error("Failed to check cached permission", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      tenantId,
      permission,
    });

    return null;
  }
}

/**
 * Invalidate user permissions cache
 *
 * @param userId User ID
 * @param tenantId Tenant ID
 */
export async function invalidateUserPermissionsCache(
  userId: string,
  tenantId: string | undefined,
): Promise<boolean> {
  const cacheKey = formatCacheKey(PERMISSION_CACHE_PREFIX, userId, tenantId);

  try {
    // Try to use Redis if available
    if (global.redisClient) {
      await global.redisClient.del(cacheKey);
    }

    // Also clear from memory cache
    memoryPermissionsCache.delete(cacheKey);

    return true;
  } catch (error) {
    logger.error("Failed to invalidate user permissions cache", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      tenantId,
    });

    return false;
  }
}

/**
 * Invalidate all permissions for a tenant
 *
 * @param tenantId Tenant ID
 */
export async function invalidateTenantPermissionsCache(
  tenantId: string,
): Promise<boolean> {
  try {
    // Try to use Redis if available
    if (global.redisClient) {
      // Get all keys with tenant prefix
      const pattern = formatTenantResource(tenantId, "permissions:*");
      const keys = await global.redisClient.keys(pattern);

      if (keys.length > 0) {
        await global.redisClient.del(keys);
      }
    }

    // Clear from memory cache
    const tenantPrefix = formatTenantResource(tenantId, "permissions:");

    Object.keys(memoryPermissionsCache).forEach((key) => {
      if (key.startsWith(tenantPrefix)) {
        memoryPermissionsCache.delete(key);
      }
    });

    return true;
  } catch (error) {
    logger.error("Failed to invalidate tenant permissions cache", {
      error: error instanceof Error ? error.message : "Unknown error",
      tenantId,
    });

    return false;
  }
}
