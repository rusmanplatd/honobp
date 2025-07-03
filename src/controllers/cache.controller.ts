import type { Context } from 'hono';
import { getCache, cacheEvents, CacheEventType } from '../utils/cache';
import * as cacheService from '../services/cache.service';
import { logger } from '../utils/observability';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { CacheDashboard } from '../utils/cache-dashboard';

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

/**
 * Get a cached value by key
 */
export const getCacheItem = async (c: Context) => {
  const { key } = c.req.valid('param');
  const namespace = c.req.query('namespace') || 'default';
  
  try {
    const value = await cacheService.get(namespace, key);
    
    if (value === null) {
      return c.json({ success: false, message: 'Cache key not found' }, 404);
    }
    
    return c.json({ success: true, data: value });
  } catch (error) {
    logger.error('Error getting cache item', { key, error });
    return c.json({ success: false, message: 'Failed to get cache item' }, 500);
  }
};

/**
 * Set a cache value
 */
export const setCacheItem = async (c: Context) => {
  const { key, value, ttl, tags } = c.req.valid('json');
  const namespace = c.req.query('namespace') || 'default';
  
  try {
    await cacheService.set(namespace, key, value, ttl);
    
    return c.json({ success: true, message: 'Cache item set successfully' });
  } catch (error) {
    logger.error('Error setting cache item', { key, error });
    return c.json({ success: false, message: 'Failed to set cache item' }, 500);
  }
};

/**
 * Delete a cache item by key
 */
export const deleteCacheItem = async (c: Context) => {
  const { key } = c.req.valid('param');
  const namespace = c.req.query('namespace') || 'default';
  
  try {
    await cacheService.del(namespace, key);
    
    return c.json({ success: true, message: 'Cache item deleted successfully' });
  } catch (error) {
    logger.error('Error deleting cache item', { key, error });
    return c.json({ success: false, message: 'Failed to delete cache item' }, 500);
  }
};

/**
 * List all cache keys matching a pattern
 */
export const listCacheKeys = async (c: Context) => {
  const { pattern } = c.req.valid('query');
  const namespace = c.req.query('namespace') || 'default';
  
  try {
    const cache = cacheService.getNamespaceCache(namespace);
    const keys = await cache.keys(pattern);
    
    return c.json({ success: true, data: keys });
  } catch (error) {
    logger.error('Error listing cache keys', { pattern, error });
    return c.json({ success: false, message: 'Failed to list cache keys' }, 500);
  }
};

/**
 * Flush all cache keys
 */
export const flushCache = async (c: Context) => {
  const namespace = c.req.query('namespace') || 'default';
  
  try {
    const cache = cacheService.getNamespaceCache(namespace);
    await cache.flush();
    
    return c.json({ success: true, message: 'Cache flushed successfully' });
  } catch (error) {
    logger.error('Error flushing cache', { error });
    return c.json({ success: false, message: 'Failed to flush cache' }, 500);
  }
};

/**
 * Invalidate cache by tag
 */
export const invalidateCacheByTag = async (c: Context) => {
  const { tag } = c.req.valid('param');
  
  try {
    const count = await cacheService.invalidateByTag(tag);
    
    return c.json({ 
      success: true, 
      message: `Cache invalidated successfully`, 
      data: { tag, count } 
    });
  } catch (error) {
    logger.error('Error invalidating cache by tag', { tag, error });
    return c.json({ success: false, message: 'Failed to invalidate cache' }, 500);
  }
};

/**
 * Get cache statistics
 */
export const getCacheStats = async (c: Context) => {
  try {
    const stats = cacheService.getStats();
    
    return c.json({ success: true, data: stats });
  } catch (error) {
    logger.error('Error getting cache stats', { error });
    return c.json({ success: false, message: 'Failed to get cache statistics' }, 500);
  }
};

/**
 * Render cache dashboard HTML
 */
export const renderCacheDashboard = async (c: Context) => {
  try {
    const cacheDashboard = CacheDashboard.getInstance();
    const html = cacheDashboard.generateHtmlDashboard();
    
    return c.html(html);
  } catch (error) {
    logger.error('Error rendering cache dashboard', { error });
    return c.json({ success: false, message: 'Failed to render cache dashboard' }, 500);
  }
};

/**
 * Start cache warming
 */
export const startCacheWarming = async (c: Context) => {
  try {
    const warmingManager = cacheService.getCacheWarmingManager();
    await warmingManager.startIntelligentWarming();
    
    return c.json({ 
      success: true, 
      message: 'Cache warming started successfully',
      data: warmingManager.getWarmingStats()
    });
  } catch (error) {
    logger.error('Error starting cache warming', { error });
    return c.json({ success: false, message: 'Failed to start cache warming' }, 500);
  }
};

/**
 * Stop cache warming
 */
export const stopCacheWarming = async (c: Context) => {
  try {
    const warmingManager = cacheService.getCacheWarmingManager();
    warmingManager.stopWarming();
    
    return c.json({ 
      success: true, 
      message: 'Cache warming stopped successfully',
      data: warmingManager.getWarmingStats()
    });
  } catch (error) {
    logger.error('Error stopping cache warming', { error });
    return c.json({ success: false, message: 'Failed to stop cache warming' }, 500);
  }
};

/**
 * Get cache warming statistics
 */
export const getCacheWarmingStats = async (c: Context) => {
  try {
    const warmingManager = cacheService.getCacheWarmingManager();
    const stats = warmingManager.getWarmingStats();
    
    return c.json({ 
      success: true, 
      data: stats
    });
  } catch (error) {
    logger.error('Error getting cache warming stats', { error });
    return c.json({ success: false, message: 'Failed to get cache warming stats' }, 500);
  }
};

/**
 * Manually trigger cache warming for a specific pattern
 */
export const triggerCacheWarming = async (c: Context) => {
  try {
    const pattern = c.req.param('pattern');
    
    if (!pattern) {
      return c.json({ success: false, message: 'Pattern parameter is required' }, 400);
    }
    
    const warmingManager = cacheService.getCacheWarmingManager();
    await warmingManager.triggerWarming(pattern);
    
    return c.json({ 
      success: true, 
      message: `Cache warming triggered for pattern: ${pattern}`,
      data: { pattern }
    });
  } catch (error) {
    logger.error('Error triggering cache warming', { error });
    return c.json({ 
      success: false, 
      message: error instanceof Error ? error.message : 'Failed to trigger cache warming'
    }, 500);
  }
};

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

// Export validators
export const validators = {
  getCacheItem: zValidator('param', cacheKeySchema),
  setCacheItem: zValidator('json', cacheSetSchema),
  deleteCacheItem: zValidator('param', cacheKeySchema),
  listCacheKeys: zValidator('query', listKeysQuerySchema),
  invalidateCacheByTag: zValidator('param', tagParamsSchema),
}; 