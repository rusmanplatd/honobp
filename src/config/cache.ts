import { env } from "./env";
import type { Context } from "hono";

/**
 * Cache configuration
 */
export const cacheConfig = {
  // General settings
  enabled: env.CACHE_ENABLED,
  defaultTtl: env.CACHE_TTL,
  prefix: env.CACHE_PREFIX,

  // Redis settings
  redis: {
    url: env.REDIS_URL,
    tls: env.REDIS_URL.startsWith("rediss://"),
    reconnectStrategy: {
      retries: 10,
      delay: 1000,
      maxDelay: 30000,
    },
  },

  // Cache strategies
  strategies: {
    // Routes that should be cached with specific settings
    routes: {
      // Health endpoints
      health: {
        ttl: 60, // 1 minute
        prefix: "health:",
        condition: () => true,
        tags: ["health", "system"],
      },

      // User endpoints (read-only)
      "users:read": {
        ttl: 300, // 5 minutes
        prefix: "users:",
        condition: (c: Context) => c.req.method === "GET",
        tags: ["users", "read"],
        varyByHeaders: ["X-Tenant-ID"],
      },

      // Permission endpoints
      permissions: {
        ttl: 3600, // 1 hour
        prefix: "permissions:",
        condition: (c: Context) => c.req.method === "GET",
        tags: ["permissions", "auth"],
        varyByHeaders: ["X-Tenant-ID"],
      },

      // Role endpoints
      roles: {
        ttl: 3600, // 1 hour
        prefix: "roles:",
        condition: (c: Context) => c.req.method === "GET",
        tags: ["roles", "auth"],
        varyByHeaders: ["X-Tenant-ID"],
      },

      // Tenant endpoints
      tenants: {
        ttl: 3600, // 1 hour
        prefix: "tenants:",
        condition: (c: Context) => c.req.method === "GET",
        tags: ["tenants", "system"],
      },

      // Metrics endpoints
      metrics: {
        ttl: 10, // 10 seconds
        prefix: "metrics:",
        condition: (c: Context) => c.req.method === "GET",
        tags: ["metrics", "system"],
      },
    },

    // Namespaces for different types of data
    namespaces: {
      users: {
        ttl: 300, // 5 minutes
        tags: ["users"],
      },
      permissions: {
        ttl: 3600, // 1 hour
        tags: ["permissions"],
      },
      roles: {
        ttl: 3600, // 1 hour
        tags: ["roles"],
      },
      tenants: {
        ttl: 3600, // 1 hour
        tags: ["tenants"],
      },
      sessions: {
        ttl: 1800, // 30 minutes
        tags: ["sessions", "auth"],
      },
      tokens: {
        ttl: 3600, // 1 hour
        tags: ["tokens", "auth"],
      },
    },
  },

  // Cache invalidation rules
  invalidation: {
    // When a user is updated, invalidate related caches
    userUpdate: ["users:*", "permissions:*", "roles:*"],

    // When a role is updated, invalidate related caches
    roleUpdate: ["roles:*", "permissions:*"],

    // When a permission is updated, invalidate related caches
    permissionUpdate: ["permissions:*"],

    // When a tenant is updated, invalidate related caches
    tenantUpdate: ["tenants:*"],

    // Tags to invalidate for specific operations
    tags: {
      userUpdate: ["users", "auth"],
      roleUpdate: ["roles", "auth"],
      permissionUpdate: ["permissions", "auth"],
      tenantUpdate: ["tenants"],
      sessionUpdate: ["sessions", "auth"],
      tokenUpdate: ["tokens", "auth"],
    },
  },

  // Cache monitoring
  monitoring: {
    enabled: env.METRICS_ENABLED,
    collectInterval: 60000, // 1 minute
    logStats: env.NODE_ENV === "development",
    alertThresholds: {
      hitRatio: 0.5, // Alert if hit ratio falls below 50%
      errorRate: 0.05, // Alert if error rate exceeds 5%
      size: 10000, // Alert if cache size exceeds 10,000 items
    },
  },
};

export default cacheConfig;
