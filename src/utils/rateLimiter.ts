/**
 * Rate Limiter Utility
 *
 * This utility provides rate limiting functionality to protect API endpoints
 * from abuse and ensure fair usage of resources.
 */

import { createClient } from "redis";
import { env } from "../config/env";
import { logger } from "./observability";
import type { Context } from "hono";

// Cache key prefix
const RATE_LIMIT_PREFIX = "rate_limit:";

// In-memory store for when Redis is unavailable
interface MemoryStoreEntry {
  count: number;
  expires: number;
  blocked?: boolean;
  blockExpires?: number;
}

const memoryStore: Record<string, MemoryStoreEntry> = {};

// Cleanup memory store every minute
setInterval(() => {
  const now = Math.floor(Date.now() / 1000);

  Object.keys(memoryStore).forEach((key) => {
    if (memoryStore[key]?.expires && memoryStore[key].expires <= now) {
      delete memoryStore[key];
    }

    // Also check for expired blocks
    if (
      memoryStore[key]?.blockExpires &&
      memoryStore[key].blockExpires <= now
    ) {
      memoryStore[key].blocked = false;
      delete memoryStore[key].blockExpires;
    }
  });
}, 60 * 1000);

/**
 * Get Redis client
 */
async function getRedisClient() {
  if (global.redisClient) {
    return global.redisClient;
  }

  return null;
}

// Response handler options
interface ResponseHandlerOptions {
  statusCode: number;
  message: string;
  windowMs: number;
}

// Rate limiter options interface
export interface RateLimiterOptions {
  windowMs?: number;
  max?: number;
  keyGenerator?: (req: Context | any) => string;
  message?: string;
  statusCode?: number;
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
  skipMethods?: string[];
  skipPaths?: string[];
  blockDuration?: number;
  blockThreshold?: number;
  handler?: (
    req: any,
    res: any,
    next: any,
    options: ResponseHandlerOptions,
  ) => void;
  // New options for simplified middleware
  limit?: number;
  window?: number;
  prefix?: string;
}

/**
 * Rate limiter middleware factory
 * Creates a rate limiter middleware with the specified options
 */
export function createRateLimiter({
  windowMs = 60 * 1000, // 1 minute by default
  max = 100, // 100 requests per windowMs by default
  keyGenerator = (req) => req.ip || "unknown", // Default key is IP address
  message = "Too many requests, please try again later",
  statusCode = 429, // Too Many Requests
  skipSuccessfulRequests = false, // Count all requests by default
  skipFailedRequests = false, // Count all requests by default
  skipMethods = ["OPTIONS"], // Skip OPTIONS requests by default
  skipPaths = [], // Don't skip any paths by default
  blockDuration = 0, // Don't block by default
  blockThreshold = 0, // Don't block by default (0 means disabled)
  handler, // Default handler
}: RateLimiterOptions = {}) {
  // Convert windowMs to seconds for Redis TTL
  const windowSeconds = Math.ceil((windowMs || 60000) / 1000);

  // Create a handler function if not provided
  const defaultHandler = (
    req: any,
    res: any,
    next: any,
    options: ResponseHandlerOptions,
  ) => {
    res.status(options.statusCode).json({
      success: false,
      message: options.message,
      retryAfter: Math.ceil(options.windowMs / 1000),
    });
  };

  // Use provided handler or default
  const responseHandler = handler || defaultHandler;

  return async function rateLimiterMiddleware(
    c: Context,
    next: () => Promise<void>,
  ) {
    // Skip rate limiting for specified methods
    if (skipMethods.includes(c.req.method)) {
      return next();
    }

    // Skip rate limiting for specified paths
    const path = new URL(c.req.url).pathname;
    if (skipPaths.some((p) => path.startsWith(p))) {
      return next();
    }

    // Generate key for this request
    const key = `rate_limit:${keyGenerator(c)}`;

    try {
      // Try to use Redis if available
      if (global.redisClient) {
        // Check if the IP is blocked
        const isBlocked =
          blockThreshold > 0 &&
          (await global.redisClient.get(`blocked:${key}`));

        if (isBlocked) {
          responseHandler(c.req, c.res, next, {
            statusCode,
            message: "IP address temporarily blocked due to too many requests",
            windowMs: parseInt(isBlocked as string) - Date.now(),
          });
          return;
        }

        // Increment counter and set expiry
        const count = await global.redisClient.incr(key);

        // Set expiry on first request
        if (count === 1) {
          await global.redisClient.expire(key, windowSeconds);
        }

        // Get TTL for the key
        const ttl = await global.redisClient.ttl(key);

        // Set headers
        c.res.headers.set("X-RateLimit-Limit", max.toString());
        c.res.headers.set(
          "X-RateLimit-Remaining",
          Math.max(0, max - count).toString(),
        );
        c.res.headers.set(
          "X-RateLimit-Reset",
          (Math.floor(Date.now() / 1000) + ttl).toString(),
        );

        // Check if limit exceeded
        if (count > max) {
          c.res.headers.set("Retry-After", ttl.toString());

          // Check if we should block this IP
          if (blockThreshold > 0 && count >= blockThreshold) {
            await global.redisClient.set(
              `blocked:${key}`,
              (Date.now() + blockDuration).toString(),
              {
                EX: Math.ceil(blockDuration / 1000),
              },
            );

            logger.warn("IP address blocked due to excessive requests", {
              ip: keyGenerator(c),
              requests: count,
              threshold: blockThreshold,
              duration: blockDuration,
            });
          }

          responseHandler(c.req, c.res, next, {
            statusCode,
            message,
            windowMs: ttl * 1000,
          });
          return;
        }
      } else {
        // Fallback to memory store
        const now = Math.floor(Date.now() / 1000);

        // Check if the IP is blocked
        if (blockThreshold > 0 && memoryStore[key]?.blocked) {
          responseHandler(c.req, c.res, next, {
            statusCode,
            message: "IP address temporarily blocked due to too many requests",
            windowMs: ((memoryStore[key].blockExpires || now) - now) * 1000,
          });
          return;
        }

        // Initialize or increment counter
        if (!memoryStore[key]) {
          memoryStore[key] = {
            count: 1,
            expires: now + windowSeconds,
          };
        } else {
          memoryStore[key].count += 1;
        }

        const count = memoryStore[key].count;
        const ttl = memoryStore[key].expires - now;

        // Set headers
        c.res.headers.set("X-RateLimit-Limit", max.toString());
        c.res.headers.set(
          "X-RateLimit-Remaining",
          Math.max(0, max - count).toString(),
        );
        c.res.headers.set(
          "X-RateLimit-Reset",
          memoryStore[key].expires.toString(),
        );

        // Check if limit exceeded
        if (count > max) {
          c.res.headers.set("Retry-After", ttl.toString());

          // Check if we should block this IP
          if (blockThreshold > 0 && count >= blockThreshold) {
            memoryStore[key].blocked = true;
            memoryStore[key].blockExpires =
              now + Math.ceil(blockDuration / 1000);

            logger.warn("IP address blocked due to excessive requests", {
              ip: keyGenerator(c),
              requests: count,
              threshold: blockThreshold,
              duration: blockDuration,
            });
          }

          responseHandler(c.req, c.res, next, {
            statusCode,
            message,
            windowMs: ttl * 1000,
          });
          return;
        }
      }

      // Continue to the next middleware
      await next();

      // Optionally decrement counter for successful requests
      if (skipSuccessfulRequests && c.res.status >= 200 && c.res.status < 300) {
        try {
          if (global.redisClient) {
            await global.redisClient.decr(key);
          } else if (memoryStore[key]) {
            memoryStore[key].count = Math.max(0, memoryStore[key].count - 1);
          }
        } catch (error) {
          // Ignore errors when decrementing
          logger.debug("Error decrementing rate limit counter", {
            error: error instanceof Error ? error.message : "Unknown error",
          });
        }
      }

      // Optionally decrement counter for failed requests
      if (skipFailedRequests && c.res.status >= 400) {
        try {
          if (global.redisClient) {
            await global.redisClient.decr(key);
          } else if (memoryStore[key]) {
            memoryStore[key].count = Math.max(0, memoryStore[key].count - 1);
          }
        } catch (error) {
          // Ignore errors when decrementing
          logger.debug("Error decrementing rate limit counter", {
            error: error instanceof Error ? error.message : "Unknown error",
          });
        }
      }
    } catch (error) {
      logger.error("Rate limiter middleware error", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
      });

      // Continue to next middleware on error
      await next();
    }
  };
}

/**
 * Create API rate limiter with default settings
 */
export function createApiRateLimiter(
  options: Partial<RateLimiterOptions> = {},
) {
  return createRateLimiter({
    windowMs: 60 * 1000, // 1 minute
    max: 100, // 100 requests per minute
    message: "Too many API requests, please try again later",
    ...options,
  });
}

/**
 * Create Auth rate limiter with stricter settings
 */
export function createAuthRateLimiter(
  options: Partial<RateLimiterOptions> = {},
) {
  return createRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10, // 10 requests per 15 minutes
    message: "Too many authentication attempts, please try again later",
    blockDuration: 30 * 60 * 1000, // Block for 30 minutes
    blockThreshold: 20, // Block after 20 requests
    ...options,
  });
}

/**
 * Check if an IP is currently rate limited
 */
export async function isRateLimited(
  ip: string,
  type: "api" | "auth" = "api",
): Promise<boolean> {
  const prefix = type === "auth" ? "auth" : "api";
  const key = `${RATE_LIMIT_PREFIX}${prefix}:${ip}`;

  try {
    // Try Redis first
    if (global.redisClient) {
      // Check if blocked
      const isBlocked = await global.redisClient.get(`blocked:${key}`);
      if (isBlocked) {
        return true;
      }

      // Check current count
      const count = await global.redisClient.get(key);
      if (!count) {
        return false;
      }

      // Compare with limit (default: 100 for API, 10 for auth)
      const limit = type === "auth" ? 10 : 100;
      return parseInt(count) >= limit;
    }

    // Fallback to memory store
    const now = Math.floor(Date.now() / 1000);

    // Check if blocked
    if (
      memoryStore[key]?.blocked &&
      memoryStore[key].blockExpires &&
      memoryStore[key].blockExpires > now
    ) {
      return true;
    }

    // Check if expired
    if (!memoryStore[key] || memoryStore[key].expires <= now) {
      return false;
    }

    // Compare with limit
    const limit = type === "auth" ? 10 : 100;
    return memoryStore[key].count >= limit;
  } catch (error) {
    logger.error("Error checking rate limit status", {
      error: error instanceof Error ? error.message : "Unknown error",
      ip,
    });

    return false; // Default to not rate limited on error
  }
}

/**
 * Block an IP address for a specified duration
 */
export async function blockIp(
  ip: string,
  durationMs: number = 3600000,
): Promise<boolean> {
  try {
    const key = `blocked:${RATE_LIMIT_PREFIX}${ip}`;
    const expirySeconds = Math.ceil(durationMs / 1000);
    const expiryTime = Date.now() + durationMs;

    // Try Redis first
    if (global.redisClient) {
      await global.redisClient.set(key, expiryTime.toString(), {
        EX: expirySeconds,
      });
    }

    // Also update memory store
    const now = Math.floor(Date.now() / 1000);

    // Create or update entry
    if (!memoryStore[key]) {
      memoryStore[key] = {
        count: 0,
        expires: now + expirySeconds,
        blocked: true,
        blockExpires: now + expirySeconds,
      };
    } else {
      memoryStore[key].blocked = true;
      memoryStore[key].blockExpires = now + expirySeconds;
    }

    logger.info("IP address blocked", {
      ip,
      duration: durationMs,
      expiresAt: new Date(expiryTime).toISOString(),
    });

    return true;
  } catch (error) {
    logger.error("Error blocking IP", {
      error: error instanceof Error ? error.message : "Unknown error",
      ip,
    });

    return false;
  }
}

/**
 * Unblock an IP address
 */
export async function unblockIp(ip: string): Promise<boolean> {
  try {
    const key = `blocked:${RATE_LIMIT_PREFIX}${ip}`;

    // Try Redis first
    if (global.redisClient) {
      await global.redisClient.del(key);
    }

    // Also update memory store
    if (memoryStore[key]) {
      memoryStore[key].blocked = false;
      delete memoryStore[key].blockExpires;
    }

    logger.info("IP address unblocked", { ip });

    return true;
  } catch (error) {
    logger.error("Error unblocking IP", {
      error: error instanceof Error ? error.message : "Unknown error",
      ip,
    });

    return false;
  }
}

/**
 * Reset rate limit for an IP address
 */
export async function resetRateLimit(ip: string): Promise<boolean> {
  try {
    const key = `${RATE_LIMIT_PREFIX}${ip}`;

    // Try Redis first
    if (global.redisClient) {
      await global.redisClient.del(key);
      await global.redisClient.del(`blocked:${key}`);
    }

    // Also update memory store
    delete memoryStore[key];
    delete memoryStore[`blocked:${key}`];

    logger.info("Rate limit reset for IP", { ip });

    return true;
  } catch (error) {
    logger.error("Error resetting rate limit", {
      error: error instanceof Error ? error.message : "Unknown error",
      ip,
    });

    return false;
  }
}

/**
 * Get rate limit status for an IP address
 */
export async function getRateLimitStatus(ip: string): Promise<{
  count: number;
  remaining: number;
  reset: number;
  blocked: boolean;
  blockExpires?: number;
} | null> {
  try {
    const key = `${RATE_LIMIT_PREFIX}${ip}`;
    const now = Math.floor(Date.now() / 1000);

    // Try Redis first
    if (global.redisClient) {
      const [count, ttl, isBlocked, blockExpires] = await Promise.all([
        global.redisClient.get(key).then((val) => parseInt(val || "0")),
        global.redisClient.ttl(key),
        global.redisClient.exists(`blocked:${key}`).then(Boolean),
        global.redisClient
          .get(`blocked:${key}`)
          .then((val) => (val ? parseInt(val) : undefined)),
      ]);

      // Default limit is 100
      const limit = 100;

      return {
        count,
        remaining: Math.max(0, limit - count),
        reset: now + (ttl > 0 ? ttl : 0),
        blocked: isBlocked,
        blockExpires,
      };
    }

    // Fallback to memory store
    if (!memoryStore[key]) {
      return {
        count: 0,
        remaining: 100,
        reset: now,
        blocked: false,
      };
    }

    // Default limit is 100
    const limit = 100;

    return {
      count: memoryStore[key].count,
      remaining: Math.max(0, limit - memoryStore[key].count),
      reset: memoryStore[key].expires,
      blocked: !!memoryStore[key].blocked,
      blockExpires: memoryStore[key].blockExpires,
    };
  } catch (error) {
    logger.error("Error getting rate limit status", {
      error: error instanceof Error ? error.message : "Unknown error",
      ip,
    });

    return null;
  }
}

/**
 * Check rate limit for a key with simplified options
 * This function is used by the rate limit middleware
 */
export async function checkRateLimit(
  key: string,
  options: RateLimiterOptions,
): Promise<{
  success: boolean;
  headers: Record<string, string>;
  remaining: number;
  limit: number;
  reset: number;
}> {
  // Extract options with defaults
  const { limit = 60, window = 60, prefix = "api" } = options;

  // Create full key
  const fullKey = `${RATE_LIMIT_PREFIX}${prefix}:${key}`;
  const now = Math.floor(Date.now() / 1000);
  const windowSeconds = window;

  try {
    let count = 0;
    let expires = now + windowSeconds;
    let blocked = false;

    // Try Redis first
    if (global.redisClient) {
      // Check if blocked
      const isBlocked = await global.redisClient.get(`blocked:${fullKey}`);
      if (isBlocked) {
        blocked = true;
      } else {
        // Increment counter and set expiry
        count = await global.redisClient.incr(fullKey);

        // Set expiry on first request
        if (count === 1) {
          await global.redisClient.expire(fullKey, windowSeconds);
        }

        // Get TTL for the key
        const ttl = await global.redisClient.ttl(fullKey);
        expires = now + ttl;
      }
    } else {
      // Fallback to memory store
      // Check if blocked
      if (
        memoryStore[fullKey]?.blocked &&
        memoryStore[fullKey].blockExpires &&
        memoryStore[fullKey].blockExpires > now
      ) {
        blocked = true;
      } else {
        // Initialize or increment counter
        if (!memoryStore[fullKey]) {
          memoryStore[fullKey] = {
            count: 1,
            expires: now + windowSeconds,
          };
        } else {
          memoryStore[fullKey].count += 1;
        }

        count = memoryStore[fullKey].count;
        expires = memoryStore[fullKey].expires;
      }
    }

    // Calculate remaining
    const remaining = Math.max(0, limit - count);
    const success = !blocked && count <= limit;

    // Return result with headers
    return {
      success,
      headers: {
        "X-RateLimit-Limit": String(limit),
        "X-RateLimit-Remaining": String(remaining),
        "X-RateLimit-Reset": String(expires),
        ...(success ? {} : { "Retry-After": String(expires - now) }),
      },
      remaining,
      limit,
      reset: expires,
    };
  } catch (error) {
    logger.error("Error checking rate limit", {
      error: error instanceof Error ? error.message : "Unknown error",
      key,
    });

    // Default to allowing the request on error
    return {
      success: true,
      headers: {
        "X-RateLimit-Limit": String(limit),
        "X-RateLimit-Remaining": String(limit - 1),
        "X-RateLimit-Reset": String(now + windowSeconds),
      },
      remaining: limit - 1,
      limit,
      reset: now + windowSeconds,
    };
  }
}
