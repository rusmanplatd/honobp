import { getCache, CacheWarmingManager } from "../utils/cache";
import { cacheMonitor } from "../utils/cache-monitor";
import { logger } from "../utils/observability";
import { cacheConfig } from "../config/cache";

// Initialize namespaces
const namespaces: Map<string, ReturnType<typeof getCache>> = new Map();

// Initialize namespaces from config
for (const [name, config] of Object.entries(
  cacheConfig.strategies.namespaces,
)) {
  namespaces.set(name, getCache(name));
}

// Initialize cache warming manager
const cacheWarmingManager = new CacheWarmingManager(getCache());

// Auto-start cache warming in production
if (process.env.NODE_ENV === "production") {
  cacheWarmingManager.startIntelligentWarming().catch((error) => {
    logger.error("Failed to start cache warming", { error });
  });
}

logger.info("Cache service initialized");

/**
 * Get cache for a specific namespace
 */
export function getNamespaceCache(namespace: string) {
  if (!namespaces.has(namespace)) {
    namespaces.set(namespace, getCache(namespace));
  }
  return namespaces.get(namespace)!;
}

/**
 * Get a cached item with timing measurement
 */
export async function get<T>(
  namespace: string,
  key: string,
): Promise<T | null> {
  const startTime = performance.now();
  const cache = getNamespaceCache(namespace);

  try {
    const result = await cache.get<T>(key);
    const duration = performance.now() - startTime;

    // Record latency
    cacheMonitor.recordLatency("get", namespace, duration);

    return result;
  } catch (error) {
    logger.error("Cache service get error", { namespace, key, error });
    return null;
  }
}

/**
 * Set a cached item with timing measurement
 */
export async function set<T>(
  namespace: string,
  key: string,
  value: T,
  ttlSeconds?: number,
): Promise<void> {
  const startTime = performance.now();
  const cache = getNamespaceCache(namespace);
  const nsConfig =
    cacheConfig.strategies.namespaces[
      namespace as keyof typeof cacheConfig.strategies.namespaces
    ];

  // Use namespace TTL as default if available
  if (!ttlSeconds && nsConfig?.ttl) {
    ttlSeconds = nsConfig.ttl;
  }

  // Use namespace tags if available
  const tags = nsConfig?.tags || [];

  try {
    await cache.set(key, value, ttlSeconds, tags);
    const duration = performance.now() - startTime;

    // Record latency
    cacheMonitor.recordLatency("set", namespace, duration);
  } catch (error) {
    logger.error("Cache service set error", { namespace, key, error });
  }
}

/**
 * Delete a cached item with timing measurement
 */
export async function del(namespace: string, key: string): Promise<void> {
  const startTime = performance.now();
  const cache = getNamespaceCache(namespace);

  try {
    await cache.del(key);
    const duration = performance.now() - startTime;

    // Record latency
    cacheMonitor.recordLatency("del", namespace, duration);
  } catch (error) {
    logger.error("Cache service delete error", { namespace, key, error });
  }
}

/**
 * Invalidate cache by namespace and pattern
 */
export async function invalidate(
  namespace: string,
  pattern: string,
): Promise<number> {
  const startTime = performance.now();
  const cache = getNamespaceCache(namespace);

  try {
    const keys = await cache.keys(pattern);

    for (const key of keys) {
      await cache.del(key);
    }

    const duration = performance.now() - startTime;

    // Record latency
    cacheMonitor.recordLatency("invalidate", namespace, duration);

    return keys.length;
  } catch (error) {
    logger.error("Cache service invalidate error", {
      namespace,
      pattern,
      error,
    });
    return 0;
  }
}

/**
 * Invalidate cache by tag
 */
export async function invalidateByTag(tag: string): Promise<number> {
  const startTime = performance.now();
  let totalInvalidated = 0;

  try {
    // Invalidate tag in all namespaces
    for (const [namespace, cache] of namespaces.entries()) {
      const count = await cache.invalidateByTag(tag);
      totalInvalidated += count;

      if (count > 0) {
        logger.debug(
          `Invalidated ${count} items with tag ${tag} in namespace ${namespace}`,
        );
      }
    }

    const duration = performance.now() - startTime;

    // Record latency
    cacheMonitor.recordLatency("invalidateByTag", "all", duration);

    return totalInvalidated;
  } catch (error) {
    logger.error("Cache service invalidateByTag error", { tag, error });
    return 0;
  }
}

/**
 * Safely invalidate cache by tag, handling undefined tags
 * @param tag The tag to invalidate (may be undefined)
 * @returns Number of invalidated items, or 0 for undefined tags
 */
async function safeInvalidateByTag(tag: string | undefined): Promise<number> {
  if (!tag) {
    return 0;
  }
  return invalidateByTag(tag);
}

/**
 * Invalidate cache for a specific operation
 * Uses predefined invalidation rules from cache config
 */
export async function invalidateOperation(operation: string): Promise<number> {
  const startTime = performance.now();
  let totalInvalidated = 0;

  try {
    // Check if operation has pattern invalidation rules
    const patterns =
      cacheConfig.invalidation[
        operation as keyof typeof cacheConfig.invalidation
      ];
    if (Array.isArray(patterns)) {
      for (const pattern of patterns) {
        // Determine namespace from pattern if possible
        const namespaceMatch = pattern.match(/^([^:]+):/);
        const namespace = namespaceMatch?.[1] ?? "default";

        const count = await invalidate(namespace, pattern);
        totalInvalidated += count;
      }
    }

    // Check if operation has tag invalidation rules
    const tagConfig =
      cacheConfig.invalidation.tags[
        operation as keyof typeof cacheConfig.invalidation.tags
      ];
    if (Array.isArray(tagConfig)) {
      for (const tag of tagConfig) {
        const count = await safeInvalidateByTag(tag);
        totalInvalidated += count;
      }
    }

    const duration = performance.now() - startTime;

    // Record latency
    cacheMonitor.recordLatency("invalidateOperation", operation, duration);

    return totalInvalidated;
  } catch (error) {
    logger.error("Cache service invalidateOperation error", {
      operation,
      error,
    });
    return 0;
  }
}

/**
 * Get cache statistics for all namespaces
 */
export function getStats(): Record<string, any> {
  const stats: Record<string, any> = {};

  for (const [namespace, cache] of namespaces.entries()) {
    stats[namespace] = cache.getStats();
  }

  return stats;
}

/**
 * Get the cache warming manager instance
 */
export function getCacheWarmingManager(): CacheWarmingManager {
  return cacheWarmingManager;
}
