import type { Context, MiddlewareHandler, Next } from 'hono';
import { getCache } from '../utils/cache';
import { logger } from '../utils/observability';

export interface CacheOptions {
  ttl?: number; // Time to live in seconds
  prefix?: string; // Cache key prefix
  methods?: string[]; // HTTP methods to cache
  getKey?: (c: Context) => string; // Custom key generator
}

const defaultOptions: CacheOptions = {
  ttl: 60, // Default 60 seconds
  prefix: 'route:',
  methods: ['GET'], // Only cache GET requests by default
  getKey: (c: Context) => {
    const url = new URL(c.req.url);
    return `${c.req.method}:${url.pathname}${url.search}`;
  }
};

/**
 * Middleware for route caching
 * @param options Cache options
 * @returns Middleware handler
 */
export const cacheMiddleware = (options: CacheOptions = {}): MiddlewareHandler => {
  const opts = { ...defaultOptions, ...options };
  const cache = getCache(opts.prefix);
  
  return async (c: Context, next: Next) => {
    // Skip caching for non-cacheable methods
    if (!opts.methods?.includes(c.req.method)) {
      return next();
    }
    
    // Generate cache key
    const key = opts.getKey!(c);
    
    try {
      // Try to get from cache
      const cached = await cache.get<{ body: string, headers: Record<string, string> }>(key);
      
      if (cached) {
        logger.debug('Cache hit', { key });
        
        // Set headers from cache
        Object.entries(cached.headers).forEach(([name, value]) => {
          c.header(name, value);
        });
        
        // Add cache header
        c.header('X-Cache', 'HIT');
        
        return c.body(cached.body);
      }
      
      logger.debug('Cache miss', { key });
      c.header('X-Cache', 'MISS');
      
      // Execute the route handler
      await next();
      
      // Only cache successful responses
      if (c.res.status >= 200 && c.res.status < 300) {
        const body = await c.res.text();
        const headers: Record<string, string> = {};
        
        // Save relevant headers
        c.res.headers.forEach((value, name) => {
          // Don't cache certain headers
          if (!['set-cookie', 'connection', 'keep-alive'].includes(name.toLowerCase())) {
            headers[name] = value;
          }
        });
        
        // Store in cache
        await cache.set(key, { body, headers }, opts.ttl);
        
        // Return the response
        return c.body(body);
      }
    } catch (error) {
      logger.error('Cache middleware error', { key, error });
      return next();
    }
  };
};

/**
 * Middleware to bypass cache for a specific route
 */
export const bypassCache: MiddlewareHandler = (c, next) => {
  c.header('X-Cache', 'BYPASS');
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
      
      logger.debug('Cache cleared', { pattern, count: keys.length });
      c.header('X-Cache-Cleared', keys.length.toString());
    } catch (error) {
      logger.error('Clear cache error', { pattern, error });
    }
    
    return next();
  };
}; 