/**
 * Advanced Rate Limiting Utility
 *
 * Provides intelligent rate limiting with adaptive throttling, burst protection,
 * and threat-based rate adjustments for the multi-tenant platform.
 */

import { getCache } from "./cache";
import { logger } from "./observability";
import { securityMonitor } from "./security-monitor";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";

export enum RateLimitType {
  GLOBAL = "global",
  USER = "user",
  IP = "ip",
  TENANT = "tenant",
  ENDPOINT = "endpoint",
  API_KEY = "api_key",
}

export interface RateLimitConfig {
  window: number; // Window in seconds
  limit: number; // Max requests per window
  burstLimit?: number; // Max burst requests
  skipOnSuccess?: boolean; // Skip rate limiting on successful auth
  message?: string; // Custom rate limit message
  headers?: boolean; // Include rate limit headers
  skipIf?: (c: Context) => boolean; // Skip rate limiting if condition is true
  keyGenerator?: (c: Context) => string; // Custom key generator
  onLimitReached?: (c: Context, info: RateLimitInfo) => void; // Callback on limit reached
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  reset: Date;
  window: number;
  current: number;
  burstUsed?: number;
  burstRemaining?: number;
}

export interface AdaptiveConfig {
  enabled: boolean;
  increaseFactor: number; // Factor to increase limit by
  decreaseFactor: number; // Factor to decrease limit by
  minLimit: number; // Minimum allowed limit
  maxLimit: number; // Maximum allowed limit
  evaluationWindow: number; // Window to evaluate performance in seconds
  successThreshold: number; // Success rate threshold for increasing limits
  errorThreshold: number; // Error rate threshold for decreasing limits
}

export class RateLimiter {
  private cache = getCache("ratelimit");
  private configs = new Map<string, RateLimitConfig>();
  private adaptiveConfigs = new Map<string, AdaptiveConfig>();
  private hitCounts = new Map<string, number>();

  // Default configurations for different endpoints
  private readonly defaultConfigs: Record<string, RateLimitConfig> = {
    // Authentication endpoints
    "auth:login": {
      window: 900, // 15 minutes
      limit: 5,
      burstLimit: 10,
      message: "Too many login attempts. Please try again later.",
    },
    "auth:password-reset": {
      window: 3600, // 1 hour
      limit: 3,
      message: "Too many password reset attempts. Please try again later.",
    },
    "auth:mfa": {
      window: 300, // 5 minutes
      limit: 10,
      message: "Too many MFA attempts. Please try again later.",
    },

    // API endpoints
    "api:read": {
      window: 60, // 1 minute
      limit: 100,
      burstLimit: 150,
      headers: true,
    },
    "api:write": {
      window: 60, // 1 minute
      limit: 30,
      burstLimit: 50,
      headers: true,
    },
    "api:admin": {
      window: 60, // 1 minute
      limit: 10,
      message: "Admin API rate limit exceeded.",
    },

    // Global limits
    "global:per-ip": {
      window: 60, // 1 minute
      limit: 1000,
      burstLimit: 1500,
      headers: true,
    },
    "global:per-user": {
      window: 60, // 1 minute
      limit: 500,
      burstLimit: 750,
      headers: true,
    },
  };

  constructor() {
    this.initializeConfigs();
    this.startAdaptiveMonitoring();
  }

  /**
   * Create rate limit middleware
   */
  createMiddleware(
    type: RateLimitType | string,
    config?: Partial<RateLimitConfig>,
  ) {
    return async (c: Context, next: Function) => {
      const rateLimitConfig = this.getConfig(type, config);

      // Check if rate limiting should be skipped
      if (rateLimitConfig.skipIf && rateLimitConfig.skipIf(c)) {
        return await next();
      }

      // Generate rate limit key
      const key = this.generateKey(type, c, rateLimitConfig);

      // Check IP blocking first
      const ipAddress = this.getClientIP(c);
      if (securityMonitor.isIPBlocked(ipAddress)) {
        throw new HTTPException(429, {
          message: "IP address is blocked due to security violations",
        });
      }

      // Check user quarantine
      const userId = c.get("userId");
      if (userId && securityMonitor.isUserQuarantined(userId)) {
        throw new HTTPException(429, {
          message: "Account temporarily restricted due to security concerns",
        });
      }

      // Perform rate limit check
      const rateLimitInfo = await this.checkRateLimit(key, rateLimitConfig, c);

      if (rateLimitInfo.remaining < 0) {
        // Rate limit exceeded
        if (rateLimitConfig.onLimitReached) {
          rateLimitConfig.onLimitReached(c, rateLimitInfo);
        }

        // Log rate limit violation
        logger.warn("Rate limit exceeded", {
          type,
          key,
          limit: rateLimitInfo.limit,
          current: rateLimitInfo.current,
          reset: rateLimitInfo.reset,
          userId,
          ipAddress,
          endpoint: c.req.path,
        });

        // Set rate limit headers
        if (rateLimitConfig.headers) {
          this.setRateLimitHeaders(c, rateLimitInfo);
        }

        const message =
          rateLimitConfig.message ||
          "Rate limit exceeded. Please try again later.";
        throw new HTTPException(429, {
          message,
          res: new Response(
            JSON.stringify({
              error: "Rate limit exceeded",
              limit: rateLimitInfo.limit,
              remaining: rateLimitInfo.remaining,
              reset: rateLimitInfo.reset.toISOString(),
              retryAfter: Math.ceil(
                (rateLimitInfo.reset.getTime() - Date.now()) / 1000,
              ),
            }),
            {
              status: 429,
              headers: {
                "Content-Type": "application/json",
                "Retry-After": Math.ceil(
                  (rateLimitInfo.reset.getTime() - Date.now()) / 1000,
                ).toString(),
              },
            },
          ),
        });
      }

      // Set rate limit headers for successful requests
      if (rateLimitConfig.headers) {
        this.setRateLimitHeaders(c, rateLimitInfo);
      }

      // Continue to next middleware
      await next();

      // Record successful request for adaptive rate limiting
      this.recordSuccess(key, type);
    };
  }

  /**
   * Check rate limit for a specific key
   */
  async checkRateLimit(
    key: string,
    config: RateLimitConfig,
    context?: Context,
  ): Promise<RateLimitInfo> {
    const now = Date.now();
    const windowStart =
      Math.floor(now / (config.window * 1000)) * (config.window * 1000);
    const windowEnd = windowStart + config.window * 1000;

    // Get current count
    const currentCount = await this.getCurrentCount(
      key,
      windowStart,
      windowEnd,
    );

    // Get adaptive limit if enabled
    const effectiveLimit = await this.getAdaptiveLimit(key, config);

    // Check burst limit if applicable
    let burstUsed = 0;
    let burstRemaining = 0;

    if (config.burstLimit) {
      burstUsed = await this.getBurstUsage(key, now);
      burstRemaining = Math.max(0, config.burstLimit - burstUsed);

      // If normal limit exceeded, check burst allowance
      if (currentCount >= effectiveLimit && burstRemaining <= 0) {
        return {
          limit: effectiveLimit,
          remaining: -1,
          reset: new Date(windowEnd),
          window: config.window,
          current: currentCount,
          burstUsed,
          burstRemaining: 0,
        };
      }
    } else if (currentCount >= effectiveLimit) {
      return {
        limit: effectiveLimit,
        remaining: -1,
        reset: new Date(windowEnd),
        window: config.window,
        current: currentCount,
      };
    }

    // Increment counter
    await this.incrementCounter(key, windowStart, windowEnd, config.window);

    // If using burst, increment burst counter
    if (config.burstLimit && currentCount >= effectiveLimit) {
      await this.incrementBurstCounter(key, now);
      burstUsed++;
      burstRemaining--;
    }

    const remaining = Math.max(0, effectiveLimit - currentCount - 1);

    return {
      limit: effectiveLimit,
      remaining,
      reset: new Date(windowEnd),
      window: config.window,
      current: currentCount + 1,
      burstUsed: config.burstLimit ? burstUsed : undefined,
      burstRemaining: config.burstLimit ? burstRemaining : undefined,
    };
  }

  /**
   * Get current rate limit status without incrementing
   */
  async getRateLimitStatus(
    key: string,
    config: RateLimitConfig,
  ): Promise<RateLimitInfo> {
    const now = Date.now();
    const windowStart =
      Math.floor(now / (config.window * 1000)) * (config.window * 1000);
    const windowEnd = windowStart + config.window * 1000;

    const currentCount = await this.getCurrentCount(
      key,
      windowStart,
      windowEnd,
    );
    const effectiveLimit = await this.getAdaptiveLimit(key, config);

    let burstUsed = 0;
    let burstRemaining = 0;

    if (config.burstLimit) {
      burstUsed = await this.getBurstUsage(key, now);
      burstRemaining = Math.max(0, config.burstLimit - burstUsed);
    }

    return {
      limit: effectiveLimit,
      remaining: Math.max(0, effectiveLimit - currentCount),
      reset: new Date(windowEnd),
      window: config.window,
      current: currentCount,
      burstUsed: config.burstLimit ? burstUsed : undefined,
      burstRemaining: config.burstLimit ? burstRemaining : undefined,
    };
  }

  /**
   * Configure adaptive rate limiting for a specific type
   */
  configureAdaptive(type: string, config: AdaptiveConfig): void {
    this.adaptiveConfigs.set(type, config);
  }

  /**
   * Reset rate limit for a specific key
   */
  async resetRateLimit(key: string): Promise<void> {
    const pattern = `${key}:*`;
    const keys = await this.cache.keys(pattern);
    await Promise.all(keys.map((k) => this.cache.del(k)));
  }

  /**
   * Get rate limit metrics
   */
  getRateLimitMetrics(): {
    totalRequests: number;
    blockedRequests: number;
    topLimitedKeys: Array<{ key: string; hits: number }>;
    adaptiveAdjustments: number;
  } {
    const totalHits = Array.from(this.hitCounts.values()).reduce(
      (sum, count) => sum + count,
      0,
    );
    const topKeys = Array.from(this.hitCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([key, hits]) => ({ key, hits }));

    return {
      totalRequests: totalHits,
      blockedRequests: 0, // Would need to track this separately
      topLimitedKeys: topKeys,
      adaptiveAdjustments: 0, // Would need to track this separately
    };
  }

  private initializeConfigs(): void {
    Object.entries(this.defaultConfigs).forEach(([key, config]) => {
      this.configs.set(key, config);
    });
  }

  private getConfig(
    type: string,
    override?: Partial<RateLimitConfig>,
  ): RateLimitConfig {
    const baseConfig =
      this.configs.get(type) || this.defaultConfigs["api:read"];
    return { ...baseConfig, ...override };
  }

  private generateKey(
    type: string | RateLimitType,
    context: Context,
    config: RateLimitConfig,
  ): string {
    if (config.keyGenerator) {
      return config.keyGenerator(context);
    }

    const parts = ["rl", type];

    switch (type) {
      case RateLimitType.USER:
        parts.push(context.get("userId") || "anonymous");
        break;
      case RateLimitType.IP:
        parts.push(this.getClientIP(context));
        break;
      case RateLimitType.TENANT:
        parts.push(context.get("tenantId") || "default");
        break;
      case RateLimitType.ENDPOINT:
        parts.push(context.req.path.replace(/[^a-zA-Z0-9]/g, "_"));
        break;
      case RateLimitType.API_KEY:
        parts.push(context.get("apiKey") || "no-key");
        break;
      default:
        // Custom type or global
        parts.push(this.getClientIP(context));
        break;
    }

    return parts.join(":");
  }

  private getClientIP(context: Context): string {
    return (
      context.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
      context.req.header("x-real-ip") ||
      context.req.header("cf-connecting-ip") ||
      "unknown"
    );
  }

  private async getCurrentCount(
    key: string,
    windowStart: number,
    windowEnd: number,
  ): Promise<number> {
    const cacheKey = `${key}:${windowStart}`;
    const count = await this.cache.get<number>(cacheKey);
    return count || 0;
  }

  private async incrementCounter(
    key: string,
    windowStart: number,
    windowEnd: number,
    windowSeconds: number,
  ): Promise<void> {
    const cacheKey = `${key}:${windowStart}`;
    const current = (await this.cache.get<number>(cacheKey)) || 0;
    await this.cache.set(cacheKey, current + 1, windowSeconds + 10); // Extra 10 seconds buffer

    // Track hits for metrics
    this.hitCounts.set(key, (this.hitCounts.get(key) || 0) + 1);
  }

  private async getBurstUsage(key: string, now: number): Promise<number> {
    const burstKey = `${key}:burst`;
    const burstData = await this.cache.get<{
      count: number;
      resetTime: number;
    }>(burstKey);

    if (!burstData || now > burstData.resetTime) {
      return 0;
    }

    return burstData.count;
  }

  private async incrementBurstCounter(key: string, now: number): Promise<void> {
    const burstKey = `${key}:burst`;
    const resetTime = now + 60 * 1000; // Reset burst counter every minute

    const current = await this.getBurstUsage(key, now);
    await this.cache.set(burstKey, { count: current + 1, resetTime }, 70); // 70 seconds TTL
  }

  private async getAdaptiveLimit(
    key: string,
    config: RateLimitConfig,
  ): Promise<number> {
    const adaptiveKey = `adaptive:${key}`;
    const adaptiveData = await this.cache.get<{
      limit: number;
      lastAdjustment: number;
    }>(adaptiveKey);

    if (!adaptiveData) {
      return config.limit;
    }

    return adaptiveData.limit;
  }

  private setRateLimitHeaders(context: Context, info: RateLimitInfo): void {
    const headers = {
      "X-RateLimit-Limit": info.limit.toString(),
      "X-RateLimit-Remaining": Math.max(0, info.remaining).toString(),
      "X-RateLimit-Reset": Math.ceil(info.reset.getTime() / 1000).toString(),
      "X-RateLimit-Window": info.window.toString(),
    };

    if (info.burstUsed !== undefined && info.burstRemaining !== undefined) {
      headers["X-RateLimit-Burst-Used"] = info.burstUsed.toString();
      headers["X-RateLimit-Burst-Remaining"] = info.burstRemaining.toString();
    }

    Object.entries(headers).forEach(([key, value]) => {
      context.res.headers.set(key, value);
    });
  }

  private recordSuccess(key: string, type: string): void {
    // This would be used for adaptive rate limiting
    // Record successful requests to potentially increase limits
    const successKey = `success:${key}`;
    this.cache
      .get<number>(successKey)
      .then((count) => {
        this.cache.set(successKey, (count || 0) + 1, 3600); // 1 hour TTL
      })
      .catch(() => {
        // Ignore cache errors for success tracking
      });
  }

  private startAdaptiveMonitoring(): void {
    // Check and adjust rate limits every 5 minutes
    setInterval(
      async () => {
        for (const [type, adaptiveConfig] of this.adaptiveConfigs.entries()) {
          if (adaptiveConfig.enabled) {
            await this.adjustAdaptiveLimits(type, adaptiveConfig);
          }
        }
      },
      5 * 60 * 1000,
    );
  }

  private async adjustAdaptiveLimits(
    type: string,
    adaptiveConfig: AdaptiveConfig,
  ): Promise<void> {
    try {
      // Get the current config for this type
      const currentConfig = this.configs.get(type);
      if (!currentConfig) {
        logger.warn("Cannot adjust adaptive limits - config not found", {
          type,
        });
        return;
      }

      // Get success/error metrics for evaluation
      const successKey = `success:${type}`;
      const errorKey = `error:${type}`;
      const totalKey = `total:${type}`;

      const [successResult, errorResult, totalResult] = await Promise.all([
        this.cache.get<number>(successKey),
        this.cache.get<number>(errorKey),
        this.cache.get<number>(totalKey),
      ]);

      // Extract counts from results with fallbacks to 0
      const successCount = successResult || 0;
      const errorCount = errorResult || 0;
      const totalCount = totalResult || 0;

      // Calculate success and error rates
      const successRate = totalCount > 0 ? successCount / totalCount : 0;
      const errorRate = totalCount > 0 ? errorCount / totalCount : 0;

      // Get current limit
      const adaptiveKey = `adaptive:${type}`;
      const adaptiveData = await this.cache.get<{
        limit: number;
        lastAdjustment: number;
      }>(adaptiveKey);
      const currentLimit = adaptiveData?.limit || currentConfig.limit;

      // Determine if we should adjust the limit
      let newLimit = currentLimit;
      let adjusted = false;

      // If success rate is high and error rate is low, increase the limit
      if (
        successRate >= adaptiveConfig.successThreshold &&
        errorRate < adaptiveConfig.errorThreshold
      ) {
        // Increase limit but don't exceed max
        newLimit = Math.min(
          adaptiveConfig.maxLimit,
          Math.floor(currentLimit * adaptiveConfig.increaseFactor),
        );
        adjusted = newLimit !== currentLimit;
      }
      // If error rate is high, decrease the limit
      else if (errorRate >= adaptiveConfig.errorThreshold) {
        // Decrease limit but don't go below min
        newLimit = Math.max(
          adaptiveConfig.minLimit,
          Math.floor(currentLimit * adaptiveConfig.decreaseFactor),
        );
        adjusted = newLimit !== currentLimit;
      }

      // Update the adaptive limit if changed
      if (adjusted) {
        await this.cache.set(
          adaptiveKey,
          {
            limit: newLimit,
            lastAdjustment: Date.now(),
          },
          24 * 60 * 60,
        ); // Store for 24 hours

        logger.info("Adjusted adaptive rate limit", {
          type,
          oldLimit: currentLimit,
          newLimit,
          successRate,
          errorRate,
        });
      }

      // Reset counters for next evaluation period
      const resetCounters =
        totalCount > 100 ||
        Date.now() - (adaptiveData?.lastAdjustment || 0) >
          adaptiveConfig.evaluationWindow * 1000;
      if (resetCounters) {
        await Promise.all([
          this.cache.set(successKey, 0, adaptiveConfig.evaluationWindow),
          this.cache.set(errorKey, 0, adaptiveConfig.evaluationWindow),
          this.cache.set(totalKey, 0, adaptiveConfig.evaluationWindow),
        ]);
      }
    } catch (error) {
      logger.error("Error adjusting adaptive rate limits", {
        error: error instanceof Error ? error.message : "Unknown error",
        type,
      });
    }
  }
}

// Global rate limiter instance
export const rateLimiter = new RateLimiter();

// Convenience middleware functions
export const createRateLimit = (
  type: RateLimitType | string,
  config?: Partial<RateLimitConfig>,
) => {
  return rateLimiter.createMiddleware(type, config);
};

// Pre-configured middleware for common use cases
export const authRateLimit = createRateLimit("auth:login");
export const apiRateLimit = createRateLimit("api:read");
export const adminRateLimit = createRateLimit("api:admin");
export const globalRateLimit = createRateLimit(RateLimitType.GLOBAL);
