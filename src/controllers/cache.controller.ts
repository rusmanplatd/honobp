import type { Context } from 'hono';
import { getCache } from '../utils/cache';
import { logger } from '../utils/observability';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';

// Schema for cache key validation
const cacheKeySchema = z.object({
  key: z.string().min(1).max(255),
});

// Schema for cache set validation
const cacheSetSchema = z.object({
  key: z.string().min(1).max(255),
  value: z.any(),
  ttl: z.number().int().positive().optional(),
});

// Schema for cache pattern validation
const cachePatternSchema = z.object({
  pattern: z.string().min(1).max(255),
});

// Schema for cache namespace validation
const cacheNamespaceSchema = z.object({
  namespace: z.string().min(1).max(255).optional(),
});

/**
 * Get a cached value by key
 */
export const getCacheItem = async (c: Context) => {
  const { key } = c.req.valid('param');
  const namespace = c.req.query('namespace');
  
  try {
    const cache = getCache(namespace);
    const value = await cache.get(key);
    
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
  const { key, value, ttl } = c.req.valid('json');
  const namespace = c.req.query('namespace');
  
  try {
    const cache = getCache(namespace);
    await cache.set(key, value, ttl);
    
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
  const namespace = c.req.query('namespace');
  
  try {
    const cache = getCache(namespace);
    await cache.del(key);
    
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
  const namespace = c.req.query('namespace');
  
  try {
    const cache = getCache(namespace);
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
  const namespace = c.req.query('namespace');
  
  try {
    const cache = getCache(namespace);
    await cache.flush();
    
    return c.json({ success: true, message: 'Cache flushed successfully' });
  } catch (error) {
    logger.error('Error flushing cache', { error });
    return c.json({ success: false, message: 'Failed to flush cache' }, 500);
  }
};

// Export validators
export const validators = {
  getCacheItem: zValidator('param', cacheKeySchema),
  setCacheItem: zValidator('json', cacheSetSchema),
  deleteCacheItem: zValidator('param', cacheKeySchema),
  listCacheKeys: zValidator('query', cachePatternSchema),
  namespace: zValidator('query', cacheNamespaceSchema),
}; 