import { env } from '../config/env';
import { logger } from './observability';
import { EventEmitter } from 'events';
import { gzipSync, gunzipSync } from 'zlib';

// Define cache interface with enhanced features
export interface Cache {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number, tags?: string[]): Promise<void>;
  del(key: string): Promise<void>;
  flush(): Promise<void>;
  keys(pattern: string): Promise<string[]>;
  invalidateByTag(tag: string): Promise<number>;
  getStats(): CacheStats;
  healthCheck(): Promise<boolean>;
  preload<T>(key: string, loader: () => Promise<T>, ttlSeconds?: number, tags?: string[]): Promise<T>;
  getOrSet<T>(key: string, loader: () => Promise<T>, ttlSeconds?: number, tags?: string[]): Promise<T>;
  mget<T>(keys: string[]): Promise<(T | null)[]>;
  mset<T>(entries: Array<{ key: string; value: T; ttlSeconds?: number; tags?: string[] }>): Promise<void>;
  exists(key: string): Promise<boolean>;
  ttl(key: string): Promise<number>;
  expire(key: string, ttlSeconds: number): Promise<void>;
  getSize(): Promise<number>;
  warmup(patterns: string[]): Promise<void>;
}

// Enhanced cache statistics interface
export interface CacheStats {
  hits: number;
  misses: number;
  sets: number;
  deletes: number;
  hitRate: number;
  size?: number;
  memoryUsage?: number;
  compressionRatio?: number;
  averageGetTime?: number;
  averageSetTime?: number;
  errorRate?: number;
  circuitBreakerState?: 'closed' | 'open' | 'half-open';
  totalOperations?: number;
  compressionSavings?: number;
  evictions?: number;
  uptime?: number;
}

// Cache events with enhanced types
const cacheEvents = new EventEmitter();

// Enhanced event types
export enum CacheEventType {
  HIT = 'hit',
  MISS = 'miss',
  SET = 'set',
  DELETE = 'delete',
  FLUSH = 'flush',
  ERROR = 'error',
  INVALIDATE_TAG = 'invalidate_tag',
  WARMUP = 'warmup',
  CIRCUIT_BREAKER_OPEN = 'circuit_breaker_open',
  CIRCUIT_BREAKER_CLOSED = 'circuit_breaker_closed',
  CIRCUIT_BREAKER_HALF_OPEN = 'circuit_breaker_half_open',
  COMPRESSION_RATIO = 'compression_ratio',
  EVICTION = 'eviction',
  MEMORY_WARNING = 'memory_warning',
  PERFORMANCE_WARNING = 'performance_warning'
}

// Enhanced circuit breaker for cache operations
class CircuitBreaker {
  private failures = 0;
  private lastFailureTime = 0;
  private state: 'closed' | 'open' | 'half-open' = 'closed';
  private readonly failureThreshold: number;
  private readonly timeout: number; // Recovery timeout
  private readonly halfOpenMaxCalls: number;
  private halfOpenCalls = 0;
  private successCount = 0;
  private totalCalls = 0;

  constructor(
    failureThreshold = env.CACHE_CIRCUIT_BREAKER_THRESHOLD,
    timeout = env.CACHE_CIRCUIT_BREAKER_TIMEOUT,
    halfOpenMaxCalls = 3
  ) {
    this.failureThreshold = failureThreshold;
    this.timeout = timeout;
    this.halfOpenMaxCalls = halfOpenMaxCalls;
  }

  async execute<T>(operation: () => Promise<T>, fallback?: () => Promise<T>): Promise<T> {
    this.totalCalls++;

    if (this.state === 'open') {
      if (Date.now() - this.lastFailureTime > this.timeout) {
        this.state = 'half-open';
        this.halfOpenCalls = 0;
        cacheEvents.emit(CacheEventType.CIRCUIT_BREAKER_HALF_OPEN, {
          state: this.state,
          failures: this.failures,
          successRate: this.getSuccessRate()
        });
      } else {
        if (fallback) {
          logger.warn('Circuit breaker is open, using fallback');
          return fallback();
        }
        throw new Error('Circuit breaker is open');
      }
    }

    if (this.state === 'half-open' && this.halfOpenCalls >= this.halfOpenMaxCalls) {
      if (fallback) {
        logger.warn('Circuit breaker half-open max calls reached, using fallback');
        return fallback();
      }
      throw new Error('Circuit breaker is half-open and max calls reached');
    }

    if (this.state === 'half-open') {
      this.halfOpenCalls++;
    }

    try {
      const result = await operation();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      if (fallback) {
        logger.warn('Cache operation failed, using fallback', { error: error instanceof Error ? error.message : 'Unknown error' });
        return fallback();
      }
      throw error;
    }
  }

  private onSuccess(): void {
    this.successCount++;
    this.failures = 0;
    
    if (this.state === 'half-open') {
      this.state = 'closed';
      cacheEvents.emit(CacheEventType.CIRCUIT_BREAKER_CLOSED, {
        state: this.state,
        successRate: this.getSuccessRate()
      });
    }
  }

  private onFailure(): void {
    this.failures++;
    this.lastFailureTime = Date.now();
    
    if (this.state === 'half-open') {
      this.state = 'open';
      cacheEvents.emit(CacheEventType.CIRCUIT_BREAKER_OPEN, {
        state: this.state,
        failures: this.failures,
        successRate: this.getSuccessRate()
      });
    } else if (this.failures >= this.failureThreshold) {
      this.state = 'open';
      cacheEvents.emit(CacheEventType.CIRCUIT_BREAKER_OPEN, {
        state: this.state,
        failures: this.failures,
        successRate: this.getSuccessRate()
      });
    }
  }

  getState(): 'closed' | 'open' | 'half-open' {
    return this.state;
  }

  getStats() {
    return {
      state: this.state,
      failures: this.failures,
      successCount: this.successCount,
      totalCalls: this.totalCalls,
      successRate: this.getSuccessRate(),
      lastFailureTime: this.lastFailureTime
    };
  }

  private getSuccessRate(): number {
    if (this.totalCalls === 0) return 1;
    return this.successCount / this.totalCalls;
  }

  reset(): void {
    this.failures = 0;
    this.successCount = 0;
    this.totalCalls = 0;
    this.lastFailureTime = 0;
    this.state = 'closed';
    this.halfOpenCalls = 0;
  }
}

// Enhanced memory cache implementation
class MemoryCache implements Cache {
  private cache: Map<string, { 
    value: any; 
    expires?: number;
    tags?: string[];
    createdAt: number;
    lastAccessed: number;
    accessCount: number;
    compressed?: boolean;
    originalSize?: number;
    compressedSize?: number;
  }>;
  
  private tagMap: Map<string, Set<string>>;
  private prefix: string;
  private stats: CacheStats & {
    totalGetTime: number;
    totalSetTime: number;
    getCount: number;
    setCount: number;
    errors: number;
    compressionSavings: number;
    evictions: number;
    totalOperations: number;
    startTime: number;
  };
  private circuitBreaker: CircuitBreaker;
  private maxSize: number;
  private maxMemory: number;
  private compressionEnabled: boolean;
  private compressionThreshold: number;
  private cleanupInterval: NodeJS.Timeout | null = null;
  private metricsEnabled: boolean;

  constructor(prefix = 'honobp:', maxSize = env.CACHE_MAX_SIZE) {
    this.cache = new Map();
    this.tagMap = new Map();
    this.prefix = prefix;
    this.maxSize = maxSize;
    this.maxMemory = env.CACHE_MAX_MEMORY;
    this.compressionEnabled = env.CACHE_COMPRESSION;
    this.compressionThreshold = env.CACHE_COMPRESSION_THRESHOLD;
    this.metricsEnabled = env.CACHE_METRICS_ENABLED;
    this.circuitBreaker = new CircuitBreaker();
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      hitRate: 0,
      totalGetTime: 0,
      totalSetTime: 0,
      getCount: 0,
      setCount: 0,
      errors: 0,
      compressionSavings: 0,
      evictions: 0,
      totalOperations: 0,
      startTime: Date.now()
    };

    // Start cleanup interval if enabled
    if (env.CACHE_CLEANUP_INTERVAL > 0) {
      this.startCleanupInterval();
    }

    // Setup event listeners for monitoring
    this.setupEventListeners();
  }

  private getKey(key: string): string {
    return `${this.prefix}${key}`;
  }

  private shouldCompress(data: string): boolean {
    return this.compressionEnabled && data.length > this.compressionThreshold;
  }

  private compressData(data: string): { compressed: Buffer; originalSize: number; compressedSize: number } {
    const originalSize = Buffer.byteLength(data, 'utf8');
    const compressed = gzipSync(data);
    const compressedSize = compressed.length;
    
    this.stats.compressionSavings += originalSize - compressedSize;
    
    if (this.metricsEnabled) {
      cacheEvents.emit(CacheEventType.COMPRESSION_RATIO, {
        originalSize,
        compressedSize,
        ratio: compressedSize / originalSize,
        savings: originalSize - compressedSize
      });
    }
    
    return { compressed, originalSize, compressedSize };
  }

  private decompressData(compressed: Buffer): string {
    return gunzipSync(compressed).toString('utf8');
  }

  private isExpired(item: { expires?: number }): boolean {
    return item.expires !== undefined && Date.now() > item.expires;
  }

  private updateStats(operation: 'hit' | 'miss' | 'set' | 'delete' | 'error', duration?: number): void {
    this.stats.totalOperations++;
    
    switch (operation) {
      case 'hit':
        this.stats.hits++;
        if (duration !== undefined) {
          this.stats.totalGetTime += duration;
          this.stats.getCount++;
        }
        break;
      case 'miss':
        this.stats.misses++;
        if (duration !== undefined) {
          this.stats.totalGetTime += duration;
          this.stats.getCount++;
        }
        break;
      case 'set':
        this.stats.sets++;
        if (duration !== undefined) {
          this.stats.totalSetTime += duration;
          this.stats.setCount++;
        }
        break;
      case 'delete':
        this.stats.deletes++;
        break;
      case 'error':
        this.stats.errors++;
        break;
    }
    
    // Update hit rate
    const totalGets = this.stats.hits + this.stats.misses;
    this.stats.hitRate = totalGets > 0 ? this.stats.hits / totalGets : 0;
  }

  async get<T>(key: string): Promise<T | null> {
    const startTime = Date.now();
    const fullKey = this.getKey(key);
    
    return this.circuitBreaker.execute(async () => {
      const item = this.cache.get(fullKey);
      
      if (!item) {
        this.updateStats('miss', Date.now() - startTime);
        cacheEvents.emit(CacheEventType.MISS, { key: fullKey });
        return null;
      }
      
      if (this.isExpired(item)) {
        this.cache.delete(fullKey);
        this.removeFromTagMaps(fullKey, item.tags);
        this.updateStats('miss', Date.now() - startTime);
        cacheEvents.emit(CacheEventType.MISS, { key: fullKey, reason: 'expired' });
        return null;
      }
      
      // Update access tracking
      item.lastAccessed = Date.now();
      item.accessCount++;
      
      let value: T;
      if (item.compressed && item.value instanceof Buffer) {
        const decompressed = this.decompressData(item.value);
        value = JSON.parse(decompressed);
      } else {
        value = item.value;
      }
      
      this.updateStats('hit', Date.now() - startTime);
      cacheEvents.emit(CacheEventType.HIT, { key: fullKey, compressed: item.compressed });
      
      return value;
    }, async () => null); // Fallback returns null on circuit breaker open
  }

  async set<T>(key: string, value: T, ttlSeconds?: number, tags?: string[]): Promise<void> {
    const startTime = Date.now();
    const fullKey = this.getKey(key);
    
    return this.circuitBreaker.execute(async () => {
      // Check if we need to evict items before adding
      if (this.cache.size >= this.maxSize) {
        await this.evictLeastRecentlyUsed();
      }
      
      // Check memory usage
      const currentMemory = this.calculateMemoryUsage();
      if (currentMemory > this.maxMemory * 0.9) { // 90% threshold
        cacheEvents.emit(CacheEventType.MEMORY_WARNING, {
          currentMemory,
          maxMemory: this.maxMemory,
          utilizationPercent: (currentMemory / this.maxMemory) * 100
        });
        
        // Force eviction if over limit
        if (currentMemory > this.maxMemory) {
          await this.evictLeastRecentlyUsed();
        }
      }
      
      const now = Date.now();
      const expires = ttlSeconds ? now + (ttlSeconds * 1000) : undefined;
      
      // Serialize and potentially compress the value
      const serialized = JSON.stringify(value);
      let finalValue: any = serialized;
      let compressed = false;
      let originalSize = Buffer.byteLength(serialized, 'utf8');
      let compressedSize = originalSize;
      
      if (this.shouldCompress(serialized)) {
        const compressionResult = this.compressData(serialized);
        finalValue = compressionResult.compressed;
        compressed = true;
        compressedSize = compressionResult.compressedSize;
      }
      
      // Remove old item from tag maps if it exists
      const oldItem = this.cache.get(fullKey);
      if (oldItem?.tags) {
        this.removeFromTagMaps(fullKey, oldItem.tags);
      }
      
      const item = {
        value: finalValue,
        expires,
        tags,
        createdAt: now,
        lastAccessed: now,
        accessCount: 0,
        compressed,
        originalSize,
        compressedSize
      };
      
      this.cache.set(fullKey, item);
      
      // Update tag mappings
      if (tags) {
        tags.forEach(tag => {
          if (!this.tagMap.has(tag)) {
            this.tagMap.set(tag, new Set());
          }
          this.tagMap.get(tag)!.add(fullKey);
        });
      }
      
      this.updateStats('set', Date.now() - startTime);
      cacheEvents.emit(CacheEventType.SET, { 
        key: fullKey, 
        tags, 
        ttl: ttlSeconds, 
        compressed,
        originalSize,
        compressedSize
      });
    });
  }

  async del(key: string): Promise<void> {
    const fullKey = this.getKey(key);
    
    return this.circuitBreaker.execute(async () => {
      const item = this.cache.get(fullKey);
      if (item) {
        this.cache.delete(fullKey);
        this.removeFromTagMaps(fullKey, item.tags);
        this.updateStats('delete');
        cacheEvents.emit(CacheEventType.DELETE, { key: fullKey });
      }
    });
  }

  async flush(): Promise<void> {
    return this.circuitBreaker.execute(async () => {
      const size = this.cache.size;
      this.cache.clear();
      this.tagMap.clear();
      this.resetStats();
      cacheEvents.emit(CacheEventType.FLUSH, { clearedItems: size });
    });
  }

  async keys(pattern: string): Promise<string[]> {
    return this.circuitBreaker.execute(async () => {
      const regex = new RegExp(pattern.replace(/\*/g, '.*'));
      const keys: string[] = [];
      
      for (const key of this.cache.keys()) {
        if (regex.test(key)) {
          keys.push(key.replace(this.prefix, ''));
        }
      }
      
      return keys;
    }, async () => []);
  }

  async invalidateByTag(tag: string): Promise<number> {
    return this.circuitBreaker.execute(async () => {
      const keys = this.tagMap.get(tag);
      if (!keys) return 0;
      
      let invalidated = 0;
      for (const key of keys) {
        if (this.cache.delete(key)) {
          invalidated++;
        }
      }
      
      this.tagMap.delete(tag);
      
      // Clean up other tag maps
      for (const [otherTag, otherKeys] of this.tagMap.entries()) {
        for (const key of keys) {
          otherKeys.delete(key);
        }
        if (otherKeys.size === 0) {
          this.tagMap.delete(otherTag);
        }
      }
      
      cacheEvents.emit(CacheEventType.INVALIDATE_TAG, { tag, invalidated });
      return invalidated;
    }, async () => 0);
  }

  getStats(): CacheStats {
    const uptime = Date.now() - this.stats.startTime;
    
    return {
      hits: this.stats.hits,
      misses: this.stats.misses,
      sets: this.stats.sets,
      deletes: this.stats.deletes,
      hitRate: this.stats.hitRate,
      size: this.cache.size,
      memoryUsage: this.calculateMemoryUsage(),
      compressionRatio: this.calculateCompressionRatio(),
      averageGetTime: this.stats.getCount > 0 ? this.stats.totalGetTime / this.stats.getCount : 0,
      averageSetTime: this.stats.setCount > 0 ? this.stats.totalSetTime / this.stats.setCount : 0,
      errorRate: this.stats.totalOperations > 0 ? this.stats.errors / this.stats.totalOperations : 0,
      circuitBreakerState: this.circuitBreaker.getState(),
      totalOperations: this.stats.totalOperations,
      compressionSavings: this.stats.compressionSavings,
      evictions: this.stats.evictions,
      uptime
    };
  }

  async healthCheck(): Promise<boolean> {
    try {
      const testKey = `__health_check_${Date.now()}`;
      const testValue = { test: true, timestamp: Date.now() };
      
      await this.set(testKey, testValue, 1);
      const retrieved = await this.get<typeof testValue>(testKey);
      await this.del(testKey);
      
      return retrieved !== null && retrieved.test === true;
    } catch (error) {
      logger.error('Cache health check failed', { error: error instanceof Error ? error.message : 'Unknown error' });
      return false;
    }
  }

  async preload<T>(key: string, loader: () => Promise<T>, ttlSeconds?: number, tags?: string[]): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }
    
    const value = await loader();
    await this.set(key, value, ttlSeconds, tags);
    return value;
  }

  async getOrSet<T>(key: string, loader: () => Promise<T>, ttlSeconds?: number, tags?: string[]): Promise<T> {
    return this.preload(key, loader, ttlSeconds, tags);
  }

  async mget<T>(keys: string[]): Promise<(T | null)[]> {
    return Promise.all(keys.map(key => this.get<T>(key)));
  }

  async mset<T>(entries: Array<{ key: string; value: T; ttlSeconds?: number; tags?: string[] }>): Promise<void> {
    await Promise.all(entries.map(entry => 
      this.set(entry.key, entry.value, entry.ttlSeconds, entry.tags)
    ));
  }

  async exists(key: string): Promise<boolean> {
    const fullKey = this.getKey(key);
    const item = this.cache.get(fullKey);
    
    if (!item) return false;
    if (this.isExpired(item)) {
      this.cache.delete(fullKey);
      this.removeFromTagMaps(fullKey, item.tags);
      return false;
    }
    
    return true;
  }

  async ttl(key: string): Promise<number> {
    const fullKey = this.getKey(key);
    const item = this.cache.get(fullKey);
    
    if (!item || !item.expires) return -1;
    if (this.isExpired(item)) return -2;
    
    return Math.floor((item.expires - Date.now()) / 1000);
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    const fullKey = this.getKey(key);
    const item = this.cache.get(fullKey);
    
    if (item) {
      item.expires = Date.now() + (ttlSeconds * 1000);
    }
  }

  async getSize(): Promise<number> {
    return this.cache.size;
  }

  async warmup(patterns: string[]): Promise<void> {
    if (!env.CACHE_WARMUP_ENABLED) return;
    
    cacheEvents.emit(CacheEventType.WARMUP, { patterns });
    
    // This is a basic implementation - in a real scenario, you might
    // load data from a database or external service based on patterns
    logger.info('Cache warmup initiated', { patterns });
  }

  private removeFromTagMaps(key: string, tags?: string[]): void {
    if (!tags) return;
    
    tags.forEach(tag => {
      const keys = this.tagMap.get(tag);
      if (keys) {
        keys.delete(key);
        if (keys.size === 0) {
          this.tagMap.delete(tag);
        }
      }
    });
  }

  private calculateMemoryUsage(): number {
    let totalSize = 0;
    
    for (const [key, item] of this.cache.entries()) {
      totalSize += Buffer.byteLength(key, 'utf8');
      totalSize += item.compressedSize || item.originalSize || 0;
      totalSize += 200; // Estimated overhead for metadata
    }
    
    return totalSize;
  }

  private calculateCompressionRatio(): number {
    let totalOriginal = 0;
    let totalCompressed = 0;
    let compressedItems = 0;
    
    for (const item of this.cache.values()) {
      if (item.compressed && item.originalSize && item.compressedSize) {
        totalOriginal += item.originalSize;
        totalCompressed += item.compressedSize;
        compressedItems++;
      }
    }
    
    return compressedItems > 0 ? totalCompressed / totalOriginal : 1;
  }

  private async evictLeastRecentlyUsed(): Promise<void> {
    if (this.cache.size === 0) return;
    
    const entries = Array.from(this.cache.entries());
    
    // Sort by last accessed time (LRU) and access count
    entries.sort(([, a], [, b]) => {
      // First priority: least recently used
      if (a.lastAccessed !== b.lastAccessed) {
        return a.lastAccessed - b.lastAccessed;
      }
      // Second priority: least frequently used
      return a.accessCount - b.accessCount;
    });
    
    // Remove the least recently/frequently used items (10% of cache or at least 1)
    const toRemove = Math.max(1, Math.floor(this.cache.size * 0.1));
    
    for (let i = 0; i < toRemove && i < entries.length; i++) {
      const entry = entries[i];
      if (entry) {
        const [key, item] = entry;
        this.cache.delete(key);
        this.removeFromTagMaps(key, item.tags);
        this.stats.evictions++;
      }
    }
    
    cacheEvents.emit(CacheEventType.EVICTION, { evicted: toRemove });
  }

  private startCleanupInterval(): void {
    this.cleanupInterval = setInterval(() => {
      this.cleanupExpiredItems();
    }, env.CACHE_CLEANUP_INTERVAL);
  }

  private cleanupExpiredItems(): void {
    let cleaned = 0;
    const now = Date.now();
    
    for (const [key, item] of this.cache.entries()) {
      if (item.expires && now > item.expires) {
        this.cache.delete(key);
        this.removeFromTagMaps(key, item.tags);
        cleaned++;
      }
    }
    
    if (cleaned > 0) {
      logger.debug('Cleaned up expired cache items', { cleaned });
    }
  }

  private setupEventListeners(): void {
    if (!this.metricsEnabled) return;
    
    cacheEvents.on(CacheEventType.ERROR, (data) => {
      logger.error('Cache error', data);
    });
    
    cacheEvents.on(CacheEventType.CIRCUIT_BREAKER_OPEN, (data) => {
      logger.warn('Cache circuit breaker opened', data);
    });
    
    cacheEvents.on(CacheEventType.MEMORY_WARNING, (data) => {
      logger.warn('Cache memory usage warning', data);
    });
    
    cacheEvents.on(CacheEventType.PERFORMANCE_WARNING, (data) => {
      logger.warn('Cache performance warning', data);
    });
  }

  private resetStats(): void {
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      hitRate: 0,
      totalGetTime: 0,
      totalSetTime: 0,
      getCount: 0,
      setCount: 0,
      errors: 0,
      compressionSavings: 0,
      evictions: 0,
      totalOperations: 0,
      startTime: Date.now()
    };
  }

  // Cleanup method for graceful shutdown
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.cache.clear();
    this.tagMap.clear();
  }
}

// Cache factory function with enhanced configuration
export function getCache(namespace?: string): Cache {
  if (!env.CACHE_ENABLED) {
    // Return a no-op cache implementation
    return {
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
          hitRate: 0,
          totalOperations: 0,
          uptime: 0
        }; 
      },
      async healthCheck() { return true; },
      async preload(key, loader) { return loader(); },
      async getOrSet(key, loader) { return loader(); },
      async mget() { return []; },
      async mset() { return; },
      async exists() { return false; },
      async ttl() { return -1; },
      async expire() { return; },
      async getSize() { return 0; },
      async warmup() { return; }
    };
  }

  const prefix = namespace ? `${env.CACHE_PREFIX}${namespace}:` : env.CACHE_PREFIX;
  return new MemoryCache(prefix);
}

// Export cache events for external monitoring
export { cacheEvents };

// Export default cache instance
export const defaultCache = getCache();

// Export cache monitoring utilities
export const getCacheMetrics = () => {
  return defaultCache.getStats();
};

export const getCacheHealth = async () => {
  return defaultCache.healthCheck();
};

// Graceful shutdown handler
process.on('SIGTERM', () => {
  if (defaultCache instanceof MemoryCache) {
    defaultCache.destroy();
  }
});

process.on('SIGINT', () => {
  if (defaultCache instanceof MemoryCache) {
    defaultCache.destroy();
  }
});

// Enhanced cache warming strategies
export class CacheWarmingManager {
  private warmingJobs: Map<string, NodeJS.Timeout> = new Map();
  private warmingStrategies: Map<string, WarmingStrategy> = new Map();

  constructor(private cache: Cache) {}

  /**
   * Register a warming strategy for a specific pattern
   */
  registerStrategy(pattern: string, strategy: WarmingStrategy): void {
    this.warmingStrategies.set(pattern, strategy);
  }

  /**
   * Start warming cache based on usage patterns
   */
  async startIntelligentWarming(): Promise<void> {
    // Warm frequently accessed user permissions
    this.scheduleWarming('user_permissions:*', async () => {
      const activeUsers = await this.getActiveUsers();
      const batchSize = 50;
      
      for (let i = 0; i < activeUsers.length; i += batchSize) {
        const batch = activeUsers.slice(i, i + batchSize);
        await Promise.all(batch.map(userId => 
          this.warmUserPermissions(userId)
        ));
        
        // Small delay between batches to avoid overwhelming the system
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }, 5 * 60 * 1000); // Every 5 minutes

    // Warm tenant configurations
    this.scheduleWarming('tenant_config:*', async () => {
      const activeTenants = await this.getActiveTenants();
      await Promise.all(activeTenants.map(tenantId => 
        this.warmTenantConfig(tenantId)
      ));
    }, 10 * 60 * 1000); // Every 10 minutes

    // Warm role hierarchies
    this.scheduleWarming('role_hierarchy:*', async () => {
      const tenants = await this.getActiveTenants();
      await Promise.all(tenants.map(tenantId => 
        this.warmRoleHierarchy(tenantId)
      ));
    }, 15 * 60 * 1000); // Every 15 minutes
  }

  private scheduleWarming(pattern: string, warmingFn: () => Promise<void>, interval: number): void {
    const job = setInterval(async () => {
      try {
        await warmingFn();
        cacheEvents.emit(CacheEventType.WARMUP, { pattern, success: true });
      } catch (error) {
        logger.error('Cache warming failed', { pattern, error });
        cacheEvents.emit(CacheEventType.ERROR, { pattern, error });
      }
    }, interval);

    this.warmingJobs.set(pattern, job);
  }

  private async getActiveUsers(): Promise<string[]> {
    // Implementation would query active users from the database
    // This is a placeholder - actual implementation would use the database
    return [];
  }

  private async getActiveTenants(): Promise<string[]> {
    // Implementation would query active tenants from the database
    return [];
  }

  private async warmUserPermissions(userId: string): Promise<void> {
    const key = `user_permissions:${userId}`;
    if (!(await this.cache.exists(key))) {
      // Load permissions from database and cache them
      // This would integrate with the permission service
    }
  }

  private async warmTenantConfig(tenantId: string): Promise<void> {
    const key = `tenant_config:${tenantId}`;
    if (!(await this.cache.exists(key))) {
      // Load tenant configuration and cache it
    }
  }

  private async warmRoleHierarchy(tenantId: string): Promise<void> {
    const key = `role_hierarchy:${tenantId}`;
    if (!(await this.cache.exists(key))) {
      // Load role hierarchy and cache it
    }
  }

  /**
   * Stop all warming jobs
   */
  stopWarming(): void {
    this.warmingJobs.forEach(job => clearInterval(job));
    this.warmingJobs.clear();
  }
}

interface WarmingStrategy {
  interval: number;
  batchSize?: number;
  priority: 'high' | 'medium' | 'low';
  loader: () => Promise<void>;
}

// Enhanced batch operations for better performance
export class BatchCacheOperations {
  constructor(private cache: Cache) {}

  /**
   * Intelligent batch get with fallback loading
   */
  async batchGetWithFallback<T>(
    keys: string[], 
    fallbackLoader: (missingKeys: string[]) => Promise<Map<string, T>>,
    ttlSeconds?: number
  ): Promise<Map<string, T>> {
    const results = new Map<string, T>();
    
    // Get all values from cache
    const cachedValues = await this.cache.mget<T>(keys);
    const missingKeys: string[] = [];
    
    // Identify missing keys
    keys.forEach((key, index) => {
      const value = cachedValues[index];
      if (value !== null && value !== undefined) {
        results.set(key, value);
      } else {
        missingKeys.push(key);
      }
    });
    
    // Load missing values
    if (missingKeys.length > 0) {
      try {
        const fallbackResults = await fallbackLoader(missingKeys);
        
        // Cache the loaded values
        const cacheEntries = Array.from(fallbackResults.entries()).map(([key, value]) => ({
          key,
          value,
          ttlSeconds,
          tags: [`batch_loaded:${Date.now()}`]
        }));
        
        await this.cache.mset(cacheEntries);
        
        // Add to results
        fallbackResults.forEach((value, key) => {
          results.set(key, value);
        });
      } catch (error) {
        logger.error('Batch fallback loading failed', { missingKeys, error });
      }
    }
    
    return results;
  }

  /**
   * Batch invalidation with dependency tracking
   */
  async batchInvalidateWithDependencies(patterns: string[]): Promise<number> {
    let totalInvalidated = 0;
    
    // Find all keys matching patterns
    const allKeys = new Set<string>();
    for (const pattern of patterns) {
      const keys = await this.cache.keys(pattern);
      keys.forEach(key => allKeys.add(key));
    }
    
    // Also find dependent keys
    const dependentKeys = await this.findDependentKeys(Array.from(allKeys));
    dependentKeys.forEach(key => allKeys.add(key));
    
    // Batch delete
    const batchSize = 100;
    const keyArray = Array.from(allKeys);
    
    for (let i = 0; i < keyArray.length; i += batchSize) {
      const batch = keyArray.slice(i, i + batchSize);
      await Promise.all(batch.map(key => this.cache.del(key)));
      totalInvalidated += batch.length;
    }
    
    return totalInvalidated;
  }

  private async findDependentKeys(keys: string[]): Promise<string[]> {
    const dependentKeys: string[] = [];
    
    // Define dependency patterns
    const dependencyRules = [
      // User permissions depend on user roles
      { from: /^user_roles:(.+)$/, to: (match: RegExpMatchArray) => `user_permissions:${match[1]}` },
      // Role permissions depend on role hierarchy
      { from: /^role_hierarchy:(.+)$/, to: (match: RegExpMatchArray) => `role_permissions:${match[1]}` },
      // Tenant configs affect user permissions in that tenant
      { from: /^tenant_config:(.+)$/, to: (match: RegExpMatchArray) => `tenant_users:${match[1]}` },
    ];
    
    for (const key of keys) {
      for (const rule of dependencyRules) {
        const match = key.match(rule.from);
        if (match) {
          const dependentKey = rule.to(match);
          if (await this.cache.exists(dependentKey)) {
            dependentKeys.push(dependentKey);
          }
        }
      }
    }
    
    return dependentKeys;
  }
}

// Smart cache invalidation based on data relationships
export class SmartCacheInvalidation {
  private invalidationRules: Map<string, InvalidationRule[]> = new Map();

  constructor(private cache: Cache) {
    this.setupDefaultRules();
  }

  private setupDefaultRules(): void {
    // User-related invalidations
    this.addRule('user_updated', [
      { pattern: 'user_permissions:*', condition: (data) => data['userId'] },
      { pattern: 'user_roles:*', condition: (data) => data['userId'] },
      { pattern: 'user_profile:*', condition: (data) => data['userId'] },
    ]);

    // Role-related invalidations
    this.addRule('role_updated', [
      { pattern: 'role_permissions:*', condition: (data) => data['roleId'] },
      { pattern: 'role_hierarchy:*', condition: (data) => data['tenantId'] },
      { pattern: 'user_permissions:*', condition: (data) => data['affectedUsers'] },
    ]);

    // Permission-related invalidations
    this.addRule('permission_updated', [
      { pattern: 'user_permissions:*', condition: (data) => data['affectedUsers'] },
      { pattern: 'role_permissions:*', condition: (data) => data['affectedRoles'] },
    ]);

    // Tenant-related invalidations
    this.addRule('tenant_updated', [
      { pattern: 'tenant_config:*', condition: (data) => data['tenantId'] },
      { pattern: 'tenant_features:*', condition: (data) => data['tenantId'] },
      { pattern: 'tenant_users:*', condition: (data) => data['tenantId'] },
    ]);
  }

  addRule(event: string, rules: InvalidationRule[]): void {
    this.invalidationRules.set(event, rules);
  }

  async invalidate(event: string, data: Record<string, any>): Promise<number> {
    const rules = this.invalidationRules.get(event);
    if (!rules) return 0;

    let totalInvalidated = 0;

    for (const rule of rules) {
      if (rule.condition && !rule.condition(data)) continue;

      try {
        const invalidated = await this.cache.invalidateByTag(rule.pattern);
        totalInvalidated += invalidated;
        
        logger.debug('Cache invalidation executed', {
          event,
          pattern: rule.pattern,
          invalidated,
          data
        });
      } catch (error) {
        logger.error('Cache invalidation failed', {
          event,
          pattern: rule.pattern,
          error,
          data
        });
      }
    }

    return totalInvalidated;
  }
}

interface InvalidationRule {
  pattern: string;
  condition?: (data: Record<string, any>) => boolean;
  delay?: number; // Delay invalidation by this many milliseconds
}

// Export enhanced cache instances
export const cacheWarmingManager = new CacheWarmingManager(getCache());
export const batchCacheOps = new BatchCacheOperations(getCache());
export const smartInvalidation = new SmartCacheInvalidation(getCache()); 