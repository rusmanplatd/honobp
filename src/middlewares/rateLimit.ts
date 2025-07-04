import type { Context, Next } from "hono";
import { HTTPException } from "hono/http-exception";
import { checkRateLimit } from "../utils/rateLimiter";
import type { RateLimiterOptions } from "../utils/rateLimiter";
import { env } from "../config/env";
import { logger } from "../utils/observability";
import { RateLimiterMemory } from "rate-limiter-flexible";
import { getTenantId } from "../utils/tenantUtils";
import * as tenantService from "../services/tenant.service";

/**
 * Rate limiting middleware factory
 *
 * @param options Rate limiter options
 * @param keyGenerator Function to generate a key from the request (defaults to IP address)
 * @returns Middleware function
 */
export const rateLimitMiddleware = (
  options: RateLimiterOptions,
  keyGenerator?: (c: Context) => string,
) => {
  return async (c: Context, next: Next) => {
    try {
      // Generate key (default to IP address)
      const key = keyGenerator
        ? keyGenerator(c)
        : c.req.header("x-forwarded-for") ||
          c.req.header("cf-connecting-ip") ||
          c.env?.remoteAddr ||
          "unknown";

      // Check rate limit
      const result = await checkRateLimit(key, options);

      // Add rate limit headers to the response
      Object.entries(result.headers).forEach(([name, value]) => {
        c.header(name, value);
      });

      // If rate limit exceeded, return 429 Too Many Requests
      if (!result.success) {
        logger.warn("Rate limit exceeded", {
          key,
          path: new URL(c.req.url).pathname,
          method: c.req.method,
          limit: result.limit,
          remaining: result.remaining,
          reset: result.reset,
        });

        throw new HTTPException(429, {
          message: "Rate limit exceeded. Please try again later.",
        });
      }

      await next();
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      logger.error("Rate limit middleware error", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
      });
      throw new HTTPException(500, { message: "Internal server error" });
    }
  };
};

/**
 * Get client IP with support for proxies and load balancers
 */
export const getClientIp = (c: Context): string => {
  return (
    c.req.header("x-forwarded-for") ||
    c.req.header("cf-connecting-ip") ||
    c.env?.remoteAddr ||
    "unknown"
  );
};

/**
 * Generate a key that includes user ID if authenticated
 */
export const getUserAwareRateLimitKey = (c: Context): string => {
  const ip = getClientIp(c);
  const userId = c.get("userId");

  return userId ? `user:${userId}:${ip}` : `ip:${ip}`;
};

/**
 * Generate a key that includes tenant ID if multi-tenancy is enabled
 */
export const getTenantAwareRateLimitKey = (c: Context): string => {
  const ip = getClientIp(c);
  const tenantId = c.get("tenantId");

  return tenantId ? `tenant:${tenantId}:${ip}` : `ip:${ip}`;
};

/**
 * Predefined rate limiters for common scenarios
 */
export const rateLimiters = {
  // Default API rate limit based on environment variables
  api: (keyGenerator?: (c: Context) => string) =>
    rateLimitMiddleware(
      {
        limit: parseInt(env.API_RATE_LIMIT_MAX),
        window: parseInt(env.API_RATE_LIMIT_WINDOW_MS) / 1000,
        prefix: "api",
        blockThreshold: parseInt(env.API_RATE_LIMIT_BLOCK_THRESHOLD),
        blockDuration: parseInt(env.API_RATE_LIMIT_BLOCK_DURATION) / 1000,
      },
      keyGenerator || getClientIp,
    ),

  // Auth endpoints rate limit based on environment variables
  auth: (keyGenerator?: (c: Context) => string) =>
    rateLimitMiddleware(
      {
        limit: parseInt(env.AUTH_RATE_LIMIT_MAX),
        window: parseInt(env.AUTH_RATE_LIMIT_WINDOW_MS) / 1000,
        prefix: "auth",
        blockThreshold: parseInt(env.AUTH_RATE_LIMIT_BLOCK_THRESHOLD),
        blockDuration: parseInt(env.AUTH_RATE_LIMIT_BLOCK_DURATION) / 1000,
      },
      keyGenerator || getClientIp,
    ),

  // User creation: 5 requests per minute
  userCreation: (keyGenerator?: (c: Context) => string) =>
    rateLimitMiddleware(
      {
        limit: 5,
        window: 60,
        prefix: "user_creation",
        blockThreshold: 10,
        blockDuration: 3600,
      },
      keyGenerator || getClientIp,
    ),

  // Password reset: 3 requests per 15 minutes
  passwordReset: (keyGenerator?: (c: Context) => string) =>
    rateLimitMiddleware(
      {
        limit: 3,
        window: 900, // 15 minutes
        prefix: "password_reset",
        blockThreshold: 6,
        blockDuration: 7200, // 2 hours
      },
      keyGenerator || getClientIp,
    ),

  // Email verification: 5 requests per hour
  emailVerification: (keyGenerator?: (c: Context) => string) =>
    rateLimitMiddleware(
      {
        limit: 5,
        window: 3600, // 1 hour
        prefix: "email_verification",
        blockThreshold: 10,
        blockDuration: 86400, // 24 hours
      },
      keyGenerator || getClientIp,
    ),

  // Custom rate limiter with tenant-specific limits
  tenant: (
    limit: number,
    window: number,
    keyGenerator?: (c: Context) => string,
  ) =>
    rateLimitMiddleware(
      {
        limit,
        window,
        prefix: "tenant",
        blockThreshold: 0, // No blocking by default for tenant-specific limits
      },
      keyGenerator || getTenantAwareRateLimitKey,
    ),

  // User-specific rate limiter
  user: (
    limit: number,
    window: number,
    keyGenerator?: (c: Context) => string,
  ) =>
    rateLimitMiddleware(
      {
        limit,
        window,
        prefix: "user",
        blockThreshold: 0, // No blocking by default for user-specific limits
      },
      keyGenerator || getUserAwareRateLimitKey,
    ),
};

// Default rate limits
const DEFAULT_POINTS = 60; // Number of points
const DEFAULT_DURATION = 60; // Per duration in seconds
const DEFAULT_BLOCK_DURATION = 0; // Block if exceeded, 0 = do not block

// Create rate limiter instance
const rateLimiter = new RateLimiterMemory({
  points: DEFAULT_POINTS,
  duration: DEFAULT_DURATION,
  blockDuration: DEFAULT_BLOCK_DURATION,
});

// Per-tenant rate limiters
const tenantRateLimiters = new Map<
  number,
  {
    perMinute: RateLimiterMemory;
    perHour: RateLimiterMemory;
    perDay: RateLimiterMemory;
    pathSpecific: Map<string, RateLimiterMemory>;
  }
>();

/**
 * Rate limiting middleware with tenant-specific limits
 */
export const rateLimitMiddlewareWithTenant = (options?: {
  points?: number;
  duration?: number;
  blockDuration?: number;
}) => {
  const points = options?.points || DEFAULT_POINTS;
  const duration = options?.duration || DEFAULT_DURATION;
  const blockDuration = options?.blockDuration || DEFAULT_BLOCK_DURATION;

  return async (c: Context, next: Next) => {
    try {
      const tenantId = getTenantId(c);
      const ip =
        c.req.header("x-forwarded-for") ||
        c.req.header("x-real-ip") ||
        "unknown";
      const path = c.req.path;

      // Generate key based on IP and tenant (if available)
      const key = tenantId ? `${ip}:${tenantId}` : ip;

      // Check for tenant-specific rate limits
      if (tenantId) {
        await handleTenantRateLimit(c, tenantId, key, path);
      } else {
        // Use default rate limiter for non-tenant requests
        await handleDefaultRateLimit(key, points, duration, blockDuration);
      }

      await next();
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("Rate limit middleware error", {
        error: error instanceof Error ? error.message : "Unknown error",
        path: c.req.path,
      });

      await next();
    }
  };
};

/**
 * Handle tenant-specific rate limiting
 */
async function handleTenantRateLimit(
  c: Context,
  tenantId: string,
  key: string,
  path: string,
) {
  // Get or create tenant rate limiters
  let tenantLimiters = tenantRateLimiters.get(tenantId);

  if (!tenantLimiters) {
    // Get tenant rate limit settings
    const rateLimits = await tenantService.getTenantRateLimits(tenantId);

    if (!rateLimits || !rateLimits.enabled) {
      // If tenant rate limits are not enabled, use default
      await handleDefaultRateLimit(
        key,
        DEFAULT_POINTS,
        DEFAULT_DURATION,
        DEFAULT_BLOCK_DURATION,
      );
      return;
    }

    // Create tenant-specific limiters
    tenantLimiters = {
      perMinute: new RateLimiterMemory({
        points: rateLimits.requestsPerMinute || 60,
        duration: 60,
        blockDuration: 0,
      }),
      perHour: new RateLimiterMemory({
        points: rateLimits.requestsPerHour || 1000,
        duration: 60 * 60,
        blockDuration: 0,
      }),
      perDay: new RateLimiterMemory({
        points: rateLimits.requestsPerDay || 10000,
        duration: 60 * 60 * 24,
        blockDuration: 0,
      }),
      pathSpecific: new Map(),
    };

    // Create path-specific limiters
    if (rateLimits.pathSpecificLimits) {
      for (const [pathPattern, limits] of Object.entries(
        rateLimits.pathSpecificLimits,
      )) {
        if (limits.requestsPerMinute) {
          tenantLimiters.pathSpecific.set(
            `${pathPattern}:minute`,
            new RateLimiterMemory({
              points: limits.requestsPerMinute,
              duration: 60,
              blockDuration: 0,
            }),
          );
        }
      }
    }

    // Store for future use
    tenantRateLimiters.set(tenantId, tenantLimiters);
  }

  // Check path-specific limits first
  for (const [pathPattern, limiter] of tenantLimiters.pathSpecific.entries()) {
    const [pattern, timeframe] = pathPattern.split(":");

    // Simple path matching (could be enhanced with regex or path-to-regexp)
    if (path.includes(pattern) || path.startsWith(pattern)) {
      try {
        await limiter.consume(`${key}:${path}`);
      } catch (error) {
        const timeframeText =
          timeframe === "minute"
            ? "minute"
            : timeframe === "hour"
              ? "hour"
              : "day";

        throw new HTTPException(429, {
          message: `Rate limit exceeded for path ${path}. Try again later.`,
          res: new Response(null, {
            status: 429,
            headers: {
              "Retry-After": "60",
              "X-RateLimit-Limit": limiter.points.toString(),
              "X-RateLimit-Remaining": "0",
              "X-RateLimit-Reset": Math.floor(
                Date.now() / 1000 + 60,
              ).toString(),
            },
          }),
        });
      }
    }
  }

  // Check per-minute limit
  try {
    await tenantLimiters.perMinute.consume(`${key}:minute`);
  } catch (error) {
    throw new HTTPException(429, {
      message: "Rate limit exceeded. Try again in a minute.",
      res: new Response(null, {
        status: 429,
        headers: {
          "Retry-After": "60",
          "X-RateLimit-Limit": tenantLimiters.perMinute.points.toString(),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": Math.floor(Date.now() / 1000 + 60).toString(),
        },
      }),
    });
  }

  // Check per-hour limit
  try {
    await tenantLimiters.perHour.consume(`${key}:hour`);
  } catch (error) {
    throw new HTTPException(429, {
      message: "Hourly rate limit exceeded. Try again later.",
      res: new Response(null, {
        status: 429,
        headers: {
          "Retry-After": "3600",
          "X-RateLimit-Limit": tenantLimiters.perHour.points.toString(),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": Math.floor(Date.now() / 1000 + 3600).toString(),
        },
      }),
    });
  }

  // Check per-day limit
  try {
    await tenantLimiters.perDay.consume(`${key}:day`);
  } catch (error) {
    throw new HTTPException(429, {
      message: "Daily rate limit exceeded. Try again tomorrow.",
      res: new Response(null, {
        status: 429,
        headers: {
          "Retry-After": "86400",
          "X-RateLimit-Limit": tenantLimiters.perDay.points.toString(),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": Math.floor(Date.now() / 1000 + 86400).toString(),
        },
      }),
    });
  }
}

/**
 * Handle default rate limiting
 */
async function handleDefaultRateLimit(
  key: string,
  points: number,
  duration: number,
  blockDuration: number,
) {
  try {
    await rateLimiter.consume(key);
  } catch (error) {
    throw new HTTPException(429, {
      message: "Too many requests. Try again later.",
      res: new Response(null, {
        status: 429,
        headers: {
          "Retry-After": duration.toString(),
          "X-RateLimit-Limit": points.toString(),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": Math.floor(
            Date.now() / 1000 + duration,
          ).toString(),
        },
      }),
    });
  }
}
