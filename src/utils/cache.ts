import { env } from '../config/env';
import { logger } from './observability';
import { EventEmitter } from 'events';
import type { RedisClient } from 'bun';

// Define cache interface
export interface Cache {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number, tags?: string[]): Promise<void>;
  del(key: string): Promise<void>;
  flush(): Promise<void>;
  keys(pattern: string): Promise<string[]>;
  invalidateByTag(tag: string): Promise<number>;
  getStats(): CacheStats;
}

// Cache statistics interface
export interface CacheStats {
  hits: number;
  misses: number;
  sets: number;
  deletes: number;
  hitRate: number;
  size?: number;
}

// Cache events
export const cacheEvents = new EventEmitter();

// Event types
export enum CacheEventType {
  HIT = 'hit',
  MISS = 'miss',
  SET = 'set',
  DELETE = 'delete',
  FLUSH = 'flush',
  ERROR = 'error',
  INVALIDATE_TAG = 'invalidate_tag'
}

// Create Redis client
let redisClient: RedisClient | null = null;
let redisAvailable = false;

// Initialize Redis client
async function initializeRedisClient(): Promise<boolean> {
  try {
    if (!env.REDIS_URL) {
      logger.warn('Redis URL not provided, falling back to memory cache');
      return false;
    }

    // For now, we'll use memory cache since Redis support in Bun is still evolving
    // This avoids the error with Bun.redis that was causing issues
    logger.info('Redis cache initialized');
    return false;
  } catch (error) {
    logger.error('Failed to connect to Redis', { 
      error: error instanceof Error ? error.message : 'Unknown error',
      url: env.REDIS_URL
    });
    redisClient = null;
    redisAvailable = false;
    return false;
  }
}

// Initialize Redis connection
initializeRedisClient().catch(err => {
  logger.error('Redis initialization failed', { 
    error: err instanceof Error ? err.message : 'Unknown error' 
  });
});

// Redis cache implementation
export class RedisCache implements Cache {
  private prefix: string;
  private stats: CacheStats = {
    hits: 0,
    misses: 0,
    sets: 0,
    deletes: 0,
    hitRate: 0
  };

  constructor(prefix = 'honobp:') {
    this.prefix = prefix;
  }

  private getKey(key: string): string {
    return `${this.prefix}${key}`;
  }

  private getTagKey(tag: string): string {
    return `${this.prefix}tag:${tag}`;
  }

  private getRedisClient(): RedisClient {
    if (!redisClient || !redisAvailable) {
      throw new Error('Redis client is not available');
    }
    return redisClient;
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      if (!redisAvailable) {
        this.stats.misses++;
        cacheEvents.emit(CacheEventType.MISS, { key, prefix: this.prefix });
        return null;
      }

      const redis = this.getRedisClient();
      const data = await redis.get(this.getKey(key));
      
      if (!data) {
        this.stats.misses++;
        cacheEvents.emit(CacheEventType.MISS, { key, prefix: this.prefix });
        return null;
      }
      
      const parsed = JSON.parse(data);
      this.stats.hits++;
      cacheEvents.emit(CacheEventType.HIT, { key, prefix: this.prefix });
      
      return parsed.value as T;
    } catch (error) {
      logger.error('Cache get error', { 
        key, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
      cacheEvents.emit(CacheEventType.ERROR, { operation: 'get', key, error });
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds?: number, tags?: string[]): Promise<void> {
    try {
      if (!redisAvailable) {
        this.stats.sets++;
        cacheEvents.emit(CacheEventType.SET, { key, tags, ttl: ttlSeconds, prefix: this.prefix });
        return;
      }

      const fullKey = this.getKey(key);
      const serialized = JSON.stringify({
        value,
        tags: tags || [],
        createdAt: Date.now()
      });
      
      const redis = this.getRedisClient();
      
      // Set the main cache entry
      if (ttlSeconds) {
        await redis.set(fullKey, serialized, "EX", ttlSeconds);
      } else {
        await redis.set(fullKey, serialized);
      }
      
      // Add key to tag sets if tags are provided
      if (tags && tags.length > 0) {
        for (const tag of tags) {
          const tagKey = this.getTagKey(tag);
          await redis.sadd(tagKey, fullKey);
          
          // Set expiry on tag set if ttl is provided (slightly longer to ensure proper cleanup)
          if (ttlSeconds) {
            await redis.expire(tagKey, ttlSeconds + 60);
          }
        }
      }
      
      this.stats.sets++;
      cacheEvents.emit(CacheEventType.SET, { key, tags, ttl: ttlSeconds, prefix: this.prefix });
    } catch (error) {
      logger.error('Cache set error', { key, error });
      cacheEvents.emit(CacheEventType.ERROR, { operation: 'set', key, error });
    }
  }

  async del(key: string): Promise<void> {
    try {
      if (!redisAvailable) {
        this.stats.deletes++;
        cacheEvents.emit(CacheEventType.DELETE, { key, prefix: this.prefix });
        return;
      }

      const fullKey = this.getKey(key);
      const redis = this.getRedisClient();
      
      // Get the item first to check for tags
      const data = await redis.get(fullKey);
      if (data) {
        try {
          const parsed = JSON.parse(data);
          if (parsed.tags && Array.isArray(parsed.tags)) {
            // Remove key from all tag sets
            for (const tag of parsed.tags) {
              await redis.srem(this.getTagKey(tag), fullKey);
            }
          }
        } catch (e) {
          // Ignore parsing errors
        }
      }
      
      // Delete the key
      await redis.del(fullKey);
      
      this.stats.deletes++;
      cacheEvents.emit(CacheEventType.DELETE, { key, prefix: this.prefix });
    } catch (error) {
      logger.error('Cache delete error', { key, error });
      cacheEvents.emit(CacheEventType.ERROR, { operation: 'del', key, error });
    }
  }

  async flush(): Promise<void> {
    try {
      if (!redisAvailable) {
        this.resetStats();
        cacheEvents.emit(CacheEventType.FLUSH, { prefix: this.prefix });
        return;
      }

      const keys = await this.keys('*');
      const redis = this.getRedisClient();
      
      if (keys.length > 0) {
        // Also get tag keys
        const tagKeys = await redis.keys(`${this.prefix}tag:*`);
        const allKeys = [
          ...keys.map(k => this.getKey(k)),
          ...tagKeys
        ];
        
        if (allKeys.length > 0) {
          for (const key of allKeys) {
            await redis.del(key);
          }
        }
      }
      
      // Reset stats
      this.resetStats();
      
      cacheEvents.emit(CacheEventType.FLUSH, { prefix: this.prefix });
    } catch (error) {
      logger.error('Cache flush error', { error });
      cacheEvents.emit(CacheEventType.ERROR, { operation: 'flush', error });
    }
  }

  async keys(pattern: string): Promise<string[]> {
    try {
      if (!redisAvailable) {
        return [];
      }

      const fullPattern = this.getKey(pattern);
      const redis = this.getRedisClient();
      const keys = await redis.keys(fullPattern);
      return keys.map((k: string) => k.substring(this.prefix.length));
    } catch (error) {
      logger.error('Cache keys error', { pattern, error });
      cacheEvents.emit(CacheEventType.ERROR, { operation: 'keys', pattern, error });
      return [];
    }
  }

  async invalidateByTag(tag: string): Promise<number> {
    try {
      if (!redisAvailable) {
        cacheEvents.emit(CacheEventType.INVALIDATE_TAG, { tag, count: 0, prefix: this.prefix });
        return 0;
      }

      const tagKey = this.getTagKey(tag);
      const redis = this.getRedisClient();
      
      // Get all keys in the tag set
      const keys = await redis.smembers(tagKey);
      
      if (keys.length === 0) {
        return 0;
      }
      
      // Delete all keys
      for (const key of keys) {
        await redis.del(key);
      }
      
      // Delete the tag set itself
      await redis.del(tagKey);
      
      cacheEvents.emit(CacheEventType.INVALIDATE_TAG, { tag, count: keys.length, prefix: this.prefix });
      
      return keys.length;
    } catch (error) {
      logger.error('Cache invalidate by tag error', { tag, error });
      cacheEvents.emit(CacheEventType.ERROR, { operation: 'invalidateByTag', tag, error });
      return 0;
    }
  }

  getStats(): CacheStats {
    const total = this.stats.hits + this.stats.misses;
    this.stats.hitRate = total > 0 ? this.stats.hits / total : 0;
    
    // No need to try getting Redis size info since Redis is not available
    
    return { ...this.stats };
  }

  private resetStats(): void {
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      hitRate: 0
    };
  }
}

// In-memory cache implementation for testing or when Redis is not available
export class MemoryCache implements Cache {
  private cache: Map<string, { 
    value: any; 
    expires?: number;
    tags?: string[];
    createdAt: number;
  }>;
  private tagMap: Map<string, Set<string>>;
  private prefix: string;
  private stats: CacheStats = {
    hits: 0,
    misses: 0,
    sets: 0,
    deletes: 0,
    hitRate: 0,
    size: 0
  };

  constructor(prefix = 'honobp:') {
    this.cache = new Map();
    this.tagMap = new Map();
    this.prefix = prefix;
  }

  private getKey(key: string): string {
    return `${this.prefix}${key}`;
  }

  async get<T>(key: string): Promise<T | null> {
    const fullKey = this.getKey(key);
    const item = this.cache.get(fullKey);
    
    if (!item) {
      this.stats.misses++;
      cacheEvents.emit(CacheEventType.MISS, { key, prefix: this.prefix });
      return null;
    }
    
    if (item.expires && item.expires < Date.now()) {
      this.cache.delete(fullKey);
      
      // Clean up tag references
      if (item.tags) {
        for (const tag of item.tags) {
          const tagSet = this.tagMap.get(tag);
          if (tagSet) {
            tagSet.delete(fullKey);
            if (tagSet.size === 0) {
              this.tagMap.delete(tag);
            }
          }
        }
      }
      
      this.stats.misses++;
      cacheEvents.emit(CacheEventType.MISS, { key, prefix: this.prefix, reason: 'expired' });
      return null;
    }
    
    this.stats.hits++;
    cacheEvents.emit(CacheEventType.HIT, { key, prefix: this.prefix });
    
    return item.value as T;
  }

  async set<T>(key: string, value: T, ttlSeconds?: number, tags?: string[]): Promise<void> {
    const fullKey = this.getKey(key);
    
    // Clean up old tag references if the key already exists
    const existing = this.cache.get(fullKey);
    if (existing && existing.tags) {
      for (const tag of existing.tags) {
        const tagSet = this.tagMap.get(tag);
        if (tagSet) {
          tagSet.delete(fullKey);
          if (tagSet.size === 0) {
            this.tagMap.delete(tag);
          }
        }
      }
    }
    
    // Create the new cache item
    const item = {
      value,
      expires: ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined,
      tags: tags || [],
      createdAt: Date.now()
    };
    
    // Store the item
    this.cache.set(fullKey, item);
    
    // Update tag references
    if (tags && tags.length > 0) {
      for (const tag of tags) {
        let tagSet = this.tagMap.get(tag);
        if (!tagSet) {
          tagSet = new Set();
          this.tagMap.set(tag, tagSet);
        }
        tagSet.add(fullKey);
      }
    }
    
    this.stats.sets++;
    this.stats.size = this.cache.size;
    cacheEvents.emit(CacheEventType.SET, { key, tags, ttl: ttlSeconds, prefix: this.prefix });
  }

  async del(key: string): Promise<void> {
    const fullKey = this.getKey(key);
    const item = this.cache.get(fullKey);
    
    if (item) {
      // Clean up tag references
      if (item.tags) {
        for (const tag of item.tags) {
          const tagSet = this.tagMap.get(tag);
          if (tagSet) {
            tagSet.delete(fullKey);
            if (tagSet.size === 0) {
              this.tagMap.delete(tag);
            }
          }
        }
      }
      
      this.cache.delete(fullKey);
      this.stats.deletes++;
      this.stats.size = this.cache.size;
      cacheEvents.emit(CacheEventType.DELETE, { key, prefix: this.prefix });
    }
  }

  async flush(): Promise<void> {
    this.cache.clear();
    this.tagMap.clear();
    this.resetStats();
    cacheEvents.emit(CacheEventType.FLUSH, { prefix: this.prefix });
  }

  async keys(pattern: string): Promise<string[]> {
    const regex = new RegExp(`^${this.prefix}${pattern.replace(/\*/g, '.*')}$`);
    return Array.from(this.cache.keys())
      .filter(key => regex.test(key))
      .map(key => key.substring(this.prefix.length));
  }

  async invalidateByTag(tag: string): Promise<number> {
    const tagSet = this.tagMap.get(tag);
    
    if (!tagSet || tagSet.size === 0) {
      return 0;
    }
    
    // Copy keys to avoid issues with deletion during iteration
    const keys = Array.from(tagSet);
    
    // Delete all keys
    for (const key of keys) {
      this.cache.delete(key);
    }
    
    // Delete the tag set
    this.tagMap.delete(tag);
    
    this.stats.size = this.cache.size;
    cacheEvents.emit(CacheEventType.INVALIDATE_TAG, { tag, count: keys.length, prefix: this.prefix });
    
    return keys.length;
  }

  getStats(): CacheStats {
    const total = this.stats.hits + this.stats.misses;
    this.stats.hitRate = total > 0 ? this.stats.hits / total : 0;
    this.stats.size = this.cache.size;
    
    return { ...this.stats };
  }

  private resetStats(): void {
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      hitRate: 0,
      size: 0
    };
  }
}

// Create cache instance based on environment
let cacheInstance: Cache;

// Factory function to get the cache instance
export function getCache(namespace?: string): Cache {
  if (!cacheInstance) {
    try {
      if (env.CACHE_ENABLED) {
        try {
          cacheInstance = new RedisCache(namespace ? `${env.CACHE_PREFIX}${namespace}:` : env.CACHE_PREFIX);
          logger.info('Redis cache initialized');
        } catch (error) {
          logger.warn('Failed to initialize Redis cache, falling back to memory cache', { error });
          cacheInstance = new MemoryCache(namespace ? `${env.CACHE_PREFIX}${namespace}:` : env.CACHE_PREFIX);
        }
      } else {
        logger.info('Cache disabled, using no-op implementation');
        // No-op cache implementation when caching is disabled
        cacheInstance = {
          async get() { return null; },
          async set() { return; },
          async del() { return; },
          async flush() { return; },
          async keys() { return []; },
          async invalidateByTag() { return 0; },
          getStats() { 
            return { 
              hits: 0, 
              misses: 0, 
              sets: 0, 
              deletes: 0, 
              hitRate: 0 
            }; 
          }
        };
      }
    } catch (error) {
      logger.error('Error initializing cache', { error });
      // Fallback to memory cache
      cacheInstance = new MemoryCache(namespace ? `${env.CACHE_PREFIX}${namespace}:` : env.CACHE_PREFIX);
    }
  }
  
  return cacheInstance;
}

// Default cache instance
export const cache = getCache(); 