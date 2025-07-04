import type { Context, MiddlewareHandler, Next } from "hono";
import { getCache } from "../utils/cache";
import { logger } from "../utils/observability";

export interface CacheOptions {
  ttl?: number; // Time to live in seconds
  prefix?: string; // Cache key prefix
  methods?: string[]; // HTTP methods to cache
  getKey?: (c: Context) => string; // Custom key generator
  tags?: string[] | ((c: Context) => string[]); // Cache tags for invalidation
  condition?: (c: Context) => boolean | Promise<boolean>; // Condition to determine if response should be cached
  varyByHeaders?: string[]; // Headers to include in cache key
  varyByQuery?: string[]; // Query parameters to include in cache key
  staleWhileRevalidate?: boolean; // Serve stale content while revalidating
  staleIfError?: boolean; // Serve stale content on error
}

const defaultOptions: CacheOptions = {
  ttl: 60, // Default 60 seconds
  prefix: "route:",
  methods: ["GET"], // Only cache GET requests by default
  getKey: (c: Context) => {
    const url = new URL(c.req.url);
    return `${c.req.method}:${url.pathname}${url.search}`;
  },
  tags: [],
  condition: () => true,
  varyByHeaders: [],
  varyByQuery: [],
  staleWhileRevalidate: false,
  staleIfError: true,
};

/**
 * Generate a cache key based on request and options
 */
function generateCacheKey(c: Context, opts: CacheOptions): string {
  if (opts.getKey) {
    return opts.getKey(c);
  }

  const url = new URL(c.req.url);
  let key = `${c.req.method}:${url.pathname}`;

  // Add query parameters to key if specified
  if (opts.varyByQuery && opts.varyByQuery.length > 0) {
    const queryParams = new URLSearchParams();
    for (const param of opts.varyByQuery) {
      const value = url.searchParams.get(param);
      if (value) {
        queryParams.append(param, value);
      }
    }
    const queryString = queryParams.toString();
    if (queryString) {
      key += `?${queryString}`;
    }
  } else {
    // Use all query params
    key += url.search;
  }

  // Add headers to key if specified
  if (opts.varyByHeaders && opts.varyByHeaders.length > 0) {
    const headerValues: Record<string, string> = {};
    for (const header of opts.varyByHeaders) {
      const value = c.req.header(header);
      if (value) {
        headerValues[header] = value;
      }
    }
    if (Object.keys(headerValues).length > 0) {
      key += `:${JSON.stringify(headerValues)}`;
    }
  }

  return key;
}

/**
 * Get cache tags for the current request
 */
function getCacheTags(c: Context, opts: CacheOptions): string[] {
  if (!opts.tags) {
    return [];
  }

  if (typeof opts.tags === "function") {
    return opts.tags(c);
  }

  return opts.tags;
}

/**
 * Middleware for route caching
 * @param options Cache options
 * @returns Middleware handler
 */
export const cacheMiddleware = (
  options: CacheOptions = {},
): MiddlewareHandler => {
  const opts = { ...defaultOptions, ...options };
  const cache = getCache(opts.prefix);

  return async (c: Context, next: Next) => {
    // Skip caching for non-cacheable methods
    if (!opts.methods?.includes(c.req.method)) {
      return next();
    }

    // Check condition if provided
    if (opts.condition) {
      const shouldCache = await Promise.resolve(opts.condition(c));
      if (!shouldCache) {
        c.header("X-Cache", "BYPASS");
        return next();
      }
    }

    // Generate cache key
    const key = generateCacheKey(c, opts);
    const tags = getCacheTags(c, opts);

    try {
      // Try to get from cache
      const cached = await cache.get<{
        body: string;
        headers: Record<string, string>;
        timestamp: number;
      }>(key);

      if (cached) {
        logger.debug("Cache hit", { key, tags });

        // Set headers from cache
        Object.entries(cached.headers).forEach(([name, value]) => {
          c.header(name, value);
        });

        // Add cache headers
        c.header("X-Cache", "HIT");
        c.header("X-Cache-Timestamp", cached.timestamp.toString());
        c.header(
          "Age",
          Math.floor((Date.now() - cached.timestamp) / 1000).toString(),
        );

        // Background revalidation if stale-while-revalidate is enabled
        if (
          opts.staleWhileRevalidate &&
          cached.timestamp + (opts.ttl || 0) * 1000 < Date.now()
        ) {
          c.header("X-Cache-Stale", "Revalidating");

          // Clone the request for background processing
          const revalidatePromise = (async () => {
            try {
              // Execute the route handler
              const clonedContext = c.clone();
              await next(clonedContext);

              // Only cache successful responses
              if (
                clonedContext.res.status >= 200 &&
                clonedContext.res.status < 300
              ) {
                const body = await clonedContext.res.text();
                const headers: Record<string, string> = {};

                // Save relevant headers
                clonedContext.res.headers.forEach((value, name) => {
                  // Don't cache certain headers
                  if (
                    !["set-cookie", "connection", "keep-alive"].includes(
                      name.toLowerCase(),
                    )
                  ) {
                    headers[name] = value;
                  }
                });

                // Store in cache
                await cache.set(
                  key,
                  {
                    body,
                    headers,
                    timestamp: Date.now(),
                  },
                  opts.ttl,
                  tags,
                );

                logger.debug("Cache revalidated in background", { key });
              }
            } catch (error) {
              logger.error("Background revalidation error", { key, error });
            }
          })();

          // Don't wait for background revalidation to complete
          setTimeout(() => revalidatePromise.catch(() => {}), 0);
        }

        return c.body(cached.body);
      }

      logger.debug("Cache miss", { key });
      c.header("X-Cache", "MISS");

      // Execute the route handler
      await next();

      // Only cache successful responses
      if (c.res.status >= 200 && c.res.status < 300) {
        const body = await c.res.text();
        const headers: Record<string, string> = {};

        // Save relevant headers
        c.res.headers.forEach((value, name) => {
          // Don't cache certain headers
          if (
            !["set-cookie", "connection", "keep-alive"].includes(
              name.toLowerCase(),
            )
          ) {
            headers[name] = value;
          }
        });

        // Store in cache
        await cache.set(
          key,
          {
            body,
            headers,
            timestamp: Date.now(),
          },
          opts.ttl,
          tags,
        );

        // Return the response
        return c.body(body);
      }
    } catch (error) {
      logger.error("Cache middleware error", { key, error });
      return next();
    }
  };
};

/**
 * Middleware to bypass cache for a specific route
 */
export const bypassCache: MiddlewareHandler = (c, next) => {
  c.header("X-Cache", "BYPASS");
  return next();
};

/**
 * Middleware to clear cache for a specific pattern
 * @param pattern Cache key pattern to clear
 */
export const clearCache = (pattern: string): MiddlewareHandler => {
  return async (c, next) => {
    try {
      const cache = getCache();
      const keys = await cache.keys(pattern);

      for (const key of keys) {
        await cache.del(key);
      }

      logger.debug("Cache cleared", { pattern, count: keys.length });
      c.header("X-Cache-Cleared", keys.length.toString());
    } catch (error) {
      logger.error("Clear cache error", { pattern, error });
    }

    return next();
  };
};

/**
 * Middleware to invalidate cache by tag
 * @param tag Cache tag to invalidate
 */
export const invalidateCacheByTag = (tag: string): MiddlewareHandler => {
  return async (c, next) => {
    try {
      const cache = getCache();
      const count = await cache.invalidateByTag(tag);

      logger.debug("Cache invalidated by tag", { tag, count });
      c.header("X-Cache-Invalidated", count.toString());
    } catch (error) {
      logger.error("Cache tag invalidation error", { tag, error });
    }

    return next();
  };
};

/**
 * Middleware to get cache statistics
 */
export const cacheStats: MiddlewareHandler = (c, next) => {
  try {
    const cache = getCache();
    const stats = cache.getStats();

    c.set("cacheStats", stats);
  } catch (error) {
    logger.error("Cache stats error", { error });
  }

  return next();
};
