import { z } from "zod";

// Schema for cache key validation
export const cacheKeySchema = z.object({
  key: z.string().min(1).max(255),
});

// Schema for cache set validation
export const cacheSetSchema = z.object({
  key: z.string().min(1).max(255),
  value: z.unknown(),
  ttl: z.number().int().positive().optional(),
  tags: z.array(z.string()).optional(),
});

// Schema for cache pattern validation
export const cachePatternSchema = z.object({
  pattern: z.string().min(1).max(255),
});

// Schema for cache namespace validation
export const cacheNamespaceSchema = z.object({
  namespace: z.string().min(1).max(255).optional(),
});

// Schema for cache tag validation
export const cacheTagSchema = z.object({
  tag: z.string().min(1).max(255),
});

// Schema for cache get validation
export const cacheGetSchema = z.object({
  key: z.string().min(1).max(255),
  namespace: z.string().optional(),
});

// Schema for cache delete validation
export const cacheDeleteSchema = z.object({
  key: z.string().min(1).max(255),
  namespace: z.string().optional(),
});

// Schema for cache exists validation
export const cacheExistsSchema = z.object({
  key: z.string().min(1).max(255),
  namespace: z.string().optional(),
});

// Schema for cache TTL validation
export const cacheTtlSchema = z.object({
  key: z.string().min(1).max(255),
  namespace: z.string().optional(),
});

// Schema for cache invalidation by tag
export const cacheInvalidateByTagSchema = z.object({
  tag: z.string().min(1).max(255),
  namespace: z.string().optional(),
});

// Response schemas
export const cacheGetResponseSchema = z.object({
  success: z.boolean(),
  data: z
    .object({
      key: z.string(),
      value: z.unknown(),
      ttl: z.number().nullable(),
      tags: z.array(z.string()).optional(),
    })
    .nullable(),
});

export const cacheSetResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
});

export const cacheDeleteResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
});

export const cacheExistsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    exists: z.boolean(),
    key: z.string(),
  }),
});

export const cacheTtlResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    key: z.string(),
    ttl: z.number().nullable(),
  }),
});

export const cacheStatsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    totalKeys: z.number(),
    totalMemory: z.number(),
    hitRate: z.number(),
    missRate: z.number(),
    evictionCount: z.number(),
    namespaces: z.array(z.string()),
  }),
});

export const cacheHealthResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    status: z.enum(["healthy", "degraded", "unhealthy"]),
    latency: z.number(),
    memoryUsage: z.number(),
    connectionCount: z.number(),
    uptime: z.number(),
  }),
});

export const cacheMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    hits: z.number(),
    misses: z.number(),
    sets: z.number(),
    deletes: z.number(),
    evictions: z.number(),
    errors: z.number(),
    totalOperations: z.number(),
    averageLatency: z.number(),
    peakMemoryUsage: z.number(),
    currentMemoryUsage: z.number(),
  }),
});

export const cacheWarmingResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    pattern: z.string(),
    keysWarmed: z.number(),
    timeElapsed: z.number(),
  }),
});

export const cachePatternKeysResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    pattern: z.string(),
    keys: z.array(z.string()),
    count: z.number(),
  }),
});

export const cacheFlushResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    namespace: z.string().optional(),
    keysFlushed: z.number(),
  }),
});

export const cacheInvalidateResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    tag: z.string(),
    keysInvalidated: z.number(),
  }),
});

// Schema for cache invalidation by pattern
export const cacheInvalidateByPatternSchema = z.object({
  pattern: z.string().min(1).max(255),
  namespace: z.string().optional(),
});

export const cacheInvalidateByPatternResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    pattern: z.string(),
    keysInvalidated: z.number(),
  }),
});

export const errorResponseSchema = z.object({
  success: z.boolean().default(false),
  message: z.string(),
  errors: z.array(z.string()).optional(),
});

// Query and params schemas for routes
export const listKeysQuerySchema = z.object({
  pattern: z.string().min(1).max(255),
  namespace: z.string().optional(),
});

export const namespaceQuerySchema = z.object({
  namespace: z.string().optional(),
});

export const tagParamsSchema = z.object({
  tag: z.string().min(1).max(255),
});

export const keyParamsSchema = z.object({
  key: z.string().min(1).max(255),
});

export const tagParamsWithNamespaceSchema = z.object({
  tag: z.string().min(1).max(255),
});

// Response schemas
export const cacheItemResponseSchema = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  message: z.string().optional(),
});

export const cacheKeysResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(z.string()).optional(),
  message: z.string().optional(),
});

export const cacheTagResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z
    .object({
      tag: z.string(),
      count: z.number(),
    })
    .optional(),
});

export const cacheSetRequestSchema = z.object({
  key: z.string().min(1).max(255),
  value: z.any(),
  ttl: z.number().int().positive().optional(),
  tags: z.array(z.string()).optional(),
});

// Response schemas for cache warming endpoints
export const cacheWarmingStatsResponseSchema = z.object({
  success: z.boolean(),
  data: z
    .object({
      totalWarmed: z.number(),
      lastWarmTime: z.number(),
      errors: z.number(),
      avgWarmTime: z.number(),
      isWarming: z.boolean(),
      activeStrategies: z.number(),
      activeJobs: z.number(),
      warmingHistory: z.array(
        z.object({
          timestamp: z.number(),
          pattern: z.string(),
          count: z.number(),
          duration: z.number(),
        }),
      ),
    })
    .optional(),
  message: z.string().optional(),
});

export const cacheWarmingTriggerResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z
    .object({
      pattern: z.string(),
    })
    .optional(),
});

// Cache dashboard response schema
export const cacheDashboardResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    stats: z.object({
      totalKeys: z.number(),
      memoryUsage: z.number(),
      hitRate: z.number(),
      missRate: z.number(),
      evictions: z.number(),
      uptime: z.number(),
    }),
    recentActivity: z.array(
      z.object({
        timestamp: z.number(),
        action: z.string(),
        key: z.string(),
        namespace: z.string().optional(),
      }),
    ),
    topKeys: z.array(
      z.object({
        key: z.string(),
        hits: z.number(),
        lastAccessed: z.number(),
        size: z.number(),
      }),
    ),
    namespaces: z.array(
      z.object({
        name: z.string(),
        keyCount: z.number(),
        memoryUsage: z.number(),
        hitRate: z.number(),
      }),
    ),
    performance: z.object({
      avgResponseTime: z.number(),
      peakMemoryUsage: z.number(),
      connectionCount: z.number(),
    }),
  }),
  message: z.string().optional(),
});
