import { env } from '../config/env';
import { logger } from './observability';

// Define cache interface
export interface Cache {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  flush(): Promise<void>;
  keys(pattern: string): Promise<string[]>;
}

// Create Redis client
let redisClient: ReturnType<typeof Bun.redis>;

try {
  // Initialize Redis client
  redisClient = Bun.redis({
    url: env.REDIS_URL,
    tls: env.REDIS_URL.startsWith('rediss://') ? {} : undefined,
  });
  
  // Test connection
  redisClient.ping().then(() => {
    logger.info('Redis connection successful');
  }).catch((err: Error) => {
    logger.error('Redis connection failed', { error: err.message });
  });
} catch (error) {
  logger.error('Failed to create Redis client', { error });
}

// Redis cache implementation
export class RedisCache implements Cache {
  private prefix: string;
  private redis: ReturnType<typeof Bun.redis>;

  constructor(prefix = 'honobp:') {
    this.prefix = prefix;
    
    if (!redisClient) {
      throw new Error('Redis client is not initialized');
    }
    
    this.redis = redisClient;
  }

  private getKey(key: string): string {
    return `${this.prefix}${key}`;
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const data = await this.redis.get(this.getKey(key));
      if (!data) return null;
      return JSON.parse(data) as T;
    } catch (error) {
      logger.error('Cache get error', { key, error });
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    try {
      const serialized = JSON.stringify(value);
      if (ttlSeconds) {
        await this.redis.set(this.getKey(key), serialized, { ex: ttlSeconds });
      } else {
        await this.redis.set(this.getKey(key), serialized);
      }
    } catch (error) {
      logger.error('Cache set error', { key, error });
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.redis.del(this.getKey(key));
    } catch (error) {
      logger.error('Cache delete error', { key, error });
    }
  }

  async flush(): Promise<void> {
    try {
      const keys = await this.keys('*');
      if (keys.length > 0) {
        await this.redis.del(...keys.map(k => this.getKey(k)));
      }
    } catch (error) {
      logger.error('Cache flush error', { error });
    }
  }

  async keys(pattern: string): Promise<string[]> {
    try {
      const fullPattern = this.getKey(pattern);
      const keys = await this.redis.keys(fullPattern);
      return keys.map((k: string) => k.substring(this.prefix.length));
    } catch (error) {
      logger.error('Cache keys error', { pattern, error });
      return [];
    }
  }
}

// In-memory cache implementation for testing or when Redis is not available
export class MemoryCache implements Cache {
  private cache: Map<string, { value: any; expires?: number }>;
  private prefix: string;

  constructor(prefix = 'honobp:') {
    this.cache = new Map();
    this.prefix = prefix;
  }

  private getKey(key: string): string {
    return `${this.prefix}${key}`;
  }

  async get<T>(key: string): Promise<T | null> {
    const fullKey = this.getKey(key);
    const item = this.cache.get(fullKey);
    
    if (!item) return null;
    
    if (item.expires && item.expires < Date.now()) {
      this.cache.delete(fullKey);
      return null;
    }
    
    return item.value as T;
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    const fullKey = this.getKey(key);
    const item = {
      value,
      expires: ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined
    };
    this.cache.set(fullKey, item);
  }

  async del(key: string): Promise<void> {
    this.cache.delete(this.getKey(key));
  }

  async flush(): Promise<void> {
    this.cache.clear();
  }

  async keys(pattern: string): Promise<string[]> {
    const regex = new RegExp(`^${this.prefix}${pattern.replace(/\*/g, '.*')}$`);
    return Array.from(this.cache.keys())
      .filter(key => regex.test(key))
      .map(key => key.substring(this.prefix.length));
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
          async keys() { return []; }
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