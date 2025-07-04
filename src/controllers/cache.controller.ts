import type { Context } from "hono";
import * as cacheService from "../services/cache.service";
import { zValidator } from "@hono/zod-validator";
import { CacheDashboard } from "../utils/cache-dashboard";
import {
  cacheKeySchema,
  cacheSetSchema,
  cachePatternSchema,
  listKeysQuerySchema,
  namespaceQuerySchema,
  tagParamsSchema,
} from "../schemas/cache.schema";
import {
  successResponse,
  notFoundResponse,
  handleControllerError,
} from "../utils/responseUtils";
import { validateRequestAndThrow } from "../utils/validator";

/**
 * Get a cached value by key
 */
export async function getCacheItem(c: Context) {
  try {
    const key = c.req.param("key");
    const namespace = c.req.query("namespace") || "default";

    const value = await cacheService.get(namespace, key);

    if (value === null) {
      return notFoundResponse(c, "Cache key not found");
    }

    return successResponse(c, value);
  } catch (error) {
    return handleControllerError(c, error, "cache item");
  }
}

/**
 * Set a cache value
 */
export async function setCacheItem(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, cacheSetSchema);
    const { key, value, ttl } = data;
    const namespace = c.req.query("namespace") || "default";

    await cacheService.set(namespace, key, value, ttl);

    return successResponse(c, { key, namespace });
  } catch (error) {
    return handleControllerError(c, error, "cache item");
  }
}

/**
 * Delete a cache item by key
 */
export async function deleteCacheItem(c: Context) {
  try {
    const key = c.req.param("key");
    const namespace = c.req.query("namespace") || "default";

    await cacheService.del(namespace, key);

    return successResponse(c, { message: "Cache item deleted successfully" });
  } catch (error) {
    return handleControllerError(c, error, "cache item deletion");
  }
}

/**
 * List all cache keys matching a pattern
 */
export async function listCacheKeys(c: Context) {
  try {
    const { pattern = "*", namespace = "default" } =
      await validateRequestAndThrow(c, listKeysQuerySchema);

    const cache = cacheService.getNamespaceCache(namespace);
    const keys = await cache.keys(pattern);

    return successResponse(c, keys);
  } catch (error) {
    return handleControllerError(c, error, "cache keys");
  }
}

/**
 * Flush all cache keys
 */
export async function flushCache(c: Context) {
  try {
    const { namespace = "default" } = await validateRequestAndThrow(
      c,
      namespaceQuerySchema,
    );

    const cache = cacheService.getNamespaceCache(namespace);
    await cache.flush();

    return successResponse(c, { message: "Cache flushed successfully" });
  } catch (error) {
    return handleControllerError(c, error, "cache flush");
  }
}

/**
 * Invalidate cache by tag
 */
export async function invalidateCacheByTag(c: Context) {
  try {
    const { tag } = await validateRequestAndThrow(c, tagParamsSchema);

    const count = await cacheService.invalidateByTag(tag);

    return successResponse(c, { tag, count });
  } catch (error) {
    return handleControllerError(c, error, "cache invalidation");
  }
}

/**
 * Get cache statistics
 */
export async function getCacheStats(c: Context) {
  try {
    const stats = cacheService.getStats();

    return successResponse(c, stats);
  } catch (error) {
    return handleControllerError(c, error, "cache statistics");
  }
}

/**
 * Render cache dashboard HTML
 */
export async function renderCacheDashboard(c: Context) {
  try {
    const cacheDashboard = CacheDashboard.getInstance();
    const html = cacheDashboard.generateHtmlDashboard();

    return c.html(html);
  } catch (error) {
    return handleControllerError(c, error, "cache dashboard");
  }
}

/**
 * Start cache warming
 */
export async function startCacheWarming(c: Context) {
  try {
    const warmingManager = cacheService.getCacheWarmingManager();
    await warmingManager.startIntelligentWarming();

    return successResponse(c, warmingManager.getWarmingStats());
  } catch (error) {
    return handleControllerError(c, error, "cache warming");
  }
}

/**
 * Stop cache warming
 */
export async function stopCacheWarming(c: Context) {
  try {
    const warmingManager = cacheService.getCacheWarmingManager();
    warmingManager.stopWarming();

    return successResponse(c, warmingManager.getWarmingStats());
  } catch (error) {
    return handleControllerError(c, error, "cache warming");
  }
}

/**
 * Get cache warming statistics
 */
export async function getCacheWarmingStats(c: Context) {
  try {
    const warmingManager = cacheService.getCacheWarmingManager();
    const stats = warmingManager.getWarmingStats();

    return successResponse(c, stats);
  } catch (error) {
    return handleControllerError(c, error, "cache warming stats");
  }
}

/**
 * Manually trigger cache warming for a specific pattern
 */
export async function triggerCacheWarming(c: Context) {
  try {
    const { pattern } = await validateRequestAndThrow(c, cachePatternSchema);

    const warmingManager = cacheService.getCacheWarmingManager();
    await warmingManager.triggerWarming(pattern);

    return successResponse(c, { pattern });
  } catch (error) {
    return handleControllerError(c, error, "cache warming");
  }
}

// Export validators
export const validators = {
  getCacheItem: zValidator("param", cacheKeySchema),
  setCacheItem: zValidator("json", cacheSetSchema),
  deleteCacheItem: zValidator("param", cacheKeySchema),
  listCacheKeys: zValidator("query", listKeysQuerySchema),
  invalidateCacheByTag: zValidator("param", tagParamsSchema),
  triggerCacheWarming: zValidator("param", cachePatternSchema),
};
