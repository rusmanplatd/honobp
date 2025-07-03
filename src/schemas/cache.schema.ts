import { z } from 'zod';

// Schema for cache key validation
export const cacheKeySchema = z.object({
  key: z.string().min(1).max(255),
});

// Schema for cache set validation
export const cacheSetSchema = z.object({
  key: z.string().min(1).max(255),
  value: z.any(),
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

// Query and params schemas for routes
export const listKeysQuerySchema = z.object({
  pattern: z.string().min(1).max(255),
  namespace: z.string().optional()
});

export const namespaceQuerySchema = z.object({
  namespace: z.string().optional()
});

export const tagParamsSchema = z.object({
  tag: z.string().min(1).max(255)
});

export const keyParamsSchema = z.object({
  key: z.string().min(1).max(255)
});

export const tagParamsWithNamespaceSchema = z.object({
  tag: z.string().min(1).max(255)
});

// Response schemas
export const cacheItemResponseSchema = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  message: z.string().optional()
});

export const cacheKeysResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(z.string()).optional(),
  message: z.string().optional()
});

export const cacheStatsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    hits: z.number(),
    misses: z.number(),
    sets: z.number(),
    deletes: z.number(),
    hitRate: z.number(),
    size: z.number().optional(),
    keys: z.number().optional(),
    type: z.string().optional()
  }).optional(),
  message: z.string().optional()
});

export const cacheTagResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z.object({
    tag: z.string(),
    count: z.number()
  }).optional()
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
  data: z.object({
    totalWarmed: z.number(),
    lastWarmTime: z.number(),
    errors: z.number(),
    avgWarmTime: z.number(),
    isWarming: z.boolean(),
    activeStrategies: z.number(),
    activeJobs: z.number(),
    warmingHistory: z.array(z.object({
      timestamp: z.number(),
      pattern: z.string(),
      count: z.number(),
      duration: z.number()
    }))
  }).optional(),
  message: z.string().optional()
});

export const cacheWarmingTriggerResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z.object({
    pattern: z.string()
  }).optional()
}); 