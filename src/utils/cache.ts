import { env } from "../config/env";
import { logger } from "./observability";
import { EventEmitter } from "events";
import { gzipSync, gunzipSync } from "zlib";

// Define cache interface with enhanced features
export interface Cache {
  get<T>(key: string): Promise<T | null>;
  set<T>(
    key: string,
    value: T,
    ttlSeconds?: number,
    tags?: string[],
  ): Promise<void>;
  del(key: string): Promise<void>;
  flush(): Promise<void>;
  keys(pattern: string): Promise<string[]>;
  invalidateByTag(tag: string): Promise<number>;
  getStats(): CacheStats;
  healthCheck(): Promise<boolean>;
  preload<T>(
    key: string,
    loader: () => Promise<T>,
    ttlSeconds?: number,
    tags?: string[],
  ): Promise<T>;
  getOrSet<T>(
    key: string,
    loader: () => Promise<T>,
    ttlSeconds?: number,
    tags?: string[],
  ): Promise<T>;
  mget<T>(keys: string[]): Promise<(T | null)[]>;
  mset<T>(
    entries: Array<{
      key: string;
      value: T;
      ttlSeconds?: number;
      tags?: string[];
    }>,
  ): Promise<void>;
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
  circuitBreakerState?: "closed" | "open" | "half-open";
  totalOperations?: number;
  compressionSavings?: number;
  evictions?: number;
  uptime?: number;
}

// Cache events with enhanced types
const cacheEvents = new EventEmitter();
cacheEvents.setMaxListeners(30); // Set max listeners to prevent warnings

// Enhanced event types
export enum CacheEventType {
  HIT = "hit",
  MISS = "miss",
  SET = "set",
  DELETE = "delete",
  FLUSH = "flush",
  ERROR = "error",
  INVALIDATE_TAG = "invalidate_tag",
  WARMUP = "warmup",
  CIRCUIT_BREAKER_OPEN = "circuit_breaker_open",
  CIRCUIT_BREAKER_CLOSED = "circuit_breaker_closed",
  CIRCUIT_BREAKER_HALF_OPEN = "circuit_breaker_half_open",
  COMPRESSION_RATIO = "compression_ratio",
  EVICTION = "eviction",
  MEMORY_WARNING = "memory_warning",
  PERFORMANCE_WARNING = "performance_warning",
}

// Enhanced circuit breaker for cache operations
class CircuitBreaker {
  private failures = 0;
  private lastFailureTime = 0;
  private state: "closed" | "open" | "half-open" = "closed";
  private readonly failureThreshold: number;
  private readonly timeout: number; // Recovery timeout
  private readonly halfOpenMaxCalls: number;
  private halfOpenCalls = 0;
  private successCount = 0;
  private totalCalls = 0;

  constructor(
    failureThreshold = env.CACHE_CIRCUIT_BREAKER_THRESHOLD,
    timeout = env.CACHE_CIRCUIT_BREAKER_TIMEOUT,
    halfOpenMaxCalls = 3,
  ) {
    this.failureThreshold = failureThreshold;
    this.timeout = timeout;
    this.halfOpenMaxCalls = halfOpenMaxCalls;
  }

  async execute<T>(
    operation: () => Promise<T>,
    fallback?: () => Promise<T>,
  ): Promise<T> {
    this.totalCalls++;

    if (this.state === "open") {
      if (Date.now() - this.lastFailureTime > this.timeout) {
        this.state = "half-open";
        this.halfOpenCalls = 0;
        cacheEvents.emit(CacheEventType.CIRCUIT_BREAKER_HALF_OPEN, {
          state: this.state,
          failures: this.failures,
          successRate: this.getSuccessRate(),
        });
      } else {
        if (fallback) {
          logger.warn("Circuit breaker is open, using fallback");
          return fallback();
        }
        throw new Error("Circuit breaker is open");
      }
    }

    if (
      this.state === "half-open" &&
      this.halfOpenCalls >= this.halfOpenMaxCalls
    ) {
      if (fallback) {
        logger.warn(
          "Circuit breaker half-open max calls reached, using fallback",
        );
        return fallback();
      }
      throw new Error("Circuit breaker is half-open and max calls reached");
    }

    if (this.state === "half-open") {
      this.halfOpenCalls++;
    }

    try {
      const result = await operation();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      if (fallback) {
        logger.warn("Cache operation failed, using fallback", {
          error: error instanceof Error ? error.message : "Unknown error",
        });
        return fallback();
      }
      throw error;
    }
  }

  private onSuccess(): void {
    this.successCount++;
    this.failures = 0;

    if (this.state === "half-open") {
      this.state = "closed";
      cacheEvents.emit(CacheEventType.CIRCUIT_BREAKER_CLOSED, {
        state: this.state,
        successRate: this.getSuccessRate(),
      });
    }
  }

  private onFailure(): void {
    this.failures++;
    this.lastFailureTime = Date.now();

    if (this.state === "half-open") {
      this.state = "open";
      cacheEvents.emit(CacheEventType.CIRCUIT_BREAKER_OPEN, {
        state: this.state,
        failures: this.failures,
        successRate: this.getSuccessRate(),
      });
    } else if (this.failures >= this.failureThreshold) {
      this.state = "open";
      cacheEvents.emit(CacheEventType.CIRCUIT_BREAKER_OPEN, {
        state: this.state,
        failures: this.failures,
        successRate: this.getSuccessRate(),
      });
    }
  }

  getState(): "closed" | "open" | "half-open" {
    return this.state;
  }

  getStats() {
    return {
      state: this.state,
      failures: this.failures,
      successCount: this.successCount,
      totalCalls: this.totalCalls,
      successRate: this.getSuccessRate(),
      lastFailureTime: this.lastFailureTime,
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
    this.state = "closed";
    this.halfOpenCalls = 0;
  }
}

// Enhanced memory cache implementation
class MemoryCache implements Cache {
  private cache: Map<
    string,
    {
      value: any;
      expires?: number;
      tags?: string[];
      createdAt: number;
      lastAccessed: number;
      accessCount: number;
      compressed?: boolean;
      originalSize?: number;
      compressedSize?: number;
    }
  >;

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

  constructor(prefix = "honobp:", maxSize = env.CACHE_MAX_SIZE) {
    this.cache = new Map();
    this.tagMap = new Map();
    this.prefix = prefix;
    this.maxSize = maxSize;
    this.maxMemory = env.CACHE_MAX_MEMORY;
    this.compressionEnabled = env.CACHE_COMPRESSION_ENABLED;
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
      startTime: Date.now(),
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

  private compressData(data: string): {
    compressed: Buffer;
    originalSize: number;
    compressedSize: number;
  } {
    const originalSize = Buffer.byteLength(data, "utf8");
    const compressed = gzipSync(data);
    const compressedSize = compressed.length;

    this.stats.compressionSavings += originalSize - compressedSize;

    if (this.metricsEnabled) {
      cacheEvents.emit(CacheEventType.COMPRESSION_RATIO, {
        originalSize,
        compressedSize,
        ratio: compressedSize / originalSize,
        savings: originalSize - compressedSize,
      });
    }

    return { compressed, originalSize, compressedSize };
  }

  private decompressData(compressed: Buffer): string {
    return gunzipSync(compressed).toString("utf8");
  }

  private isExpired(item: { expires?: number }): boolean {
    return item.expires !== undefined && Date.now() > item.expires;
  }

  private updateStats(
    operation: "hit" | "miss" | "set" | "delete" | "error",
    duration?: number,
  ): void {
    this.stats.totalOperations++;

    switch (operation) {
      case "hit":
        this.stats.hits++;
        if (duration !== undefined) {
          this.stats.totalGetTime += duration;
          this.stats.getCount++;
        }
        break;
      case "miss":
        this.stats.misses++;
        if (duration !== undefined) {
          this.stats.totalGetTime += duration;
          this.stats.getCount++;
        }
        break;
      case "set":
        this.stats.sets++;
        if (duration !== undefined) {
          this.stats.totalSetTime += duration;
          this.stats.setCount++;
        }
        break;
      case "delete":
        this.stats.deletes++;
        break;
      case "error":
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

    return this.circuitBreaker.execute(
      async () => {
        const item = this.cache.get(fullKey);

        if (!item) {
          this.updateStats("miss", Date.now() - startTime);
          cacheEvents.emit(CacheEventType.MISS, { key: fullKey });
          return null;
        }

        if (this.isExpired(item)) {
          this.cache.delete(fullKey);
          this.removeFromTagMaps(fullKey, item.tags);
          this.updateStats("miss", Date.now() - startTime);
          cacheEvents.emit(CacheEventType.MISS, {
            key: fullKey,
            reason: "expired",
          });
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

        this.updateStats("hit", Date.now() - startTime);
        cacheEvents.emit(CacheEventType.HIT, {
          key: fullKey,
          compressed: item.compressed,
        });

        return value;
      },
      async () => null,
    ); // Fallback returns null on circuit breaker open
  }

  async set<T>(
    key: string,
    value: T,
    ttlSeconds?: number,
    tags?: string[],
  ): Promise<void> {
    const startTime = Date.now();
    const fullKey = this.getKey(key);

    return this.circuitBreaker.execute(async () => {
      // Check if we need to evict items before adding
      if (this.cache.size >= this.maxSize) {
        await this.evictLeastRecentlyUsed();
      }

      // Check memory usage
      const currentMemory = this.calculateMemoryUsage();
      if (currentMemory > this.maxMemory * 0.9) {
        // 90% threshold
        cacheEvents.emit(CacheEventType.MEMORY_WARNING, {
          currentMemory,
          maxMemory: this.maxMemory,
          utilizationPercent: (currentMemory / this.maxMemory) * 100,
        });

        // Force eviction if over limit
        if (currentMemory > this.maxMemory) {
          await this.evictLeastRecentlyUsed();
        }
      }

      const now = Date.now();
      const expires = ttlSeconds ? now + ttlSeconds * 1000 : undefined;

      // Serialize and potentially compress the value
      const serialized = JSON.stringify(value);
      let finalValue: any = serialized;
      let compressed = false;
      let originalSize = Buffer.byteLength(serialized, "utf8");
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
        compressedSize,
      };

      this.cache.set(fullKey, item);

      // Update tag mappings
      if (tags) {
        tags.forEach((tag) => {
          if (!this.tagMap.has(tag)) {
            this.tagMap.set(tag, new Set());
          }
          this.tagMap.get(tag)!.add(fullKey);
        });
      }

      this.updateStats("set", Date.now() - startTime);
      cacheEvents.emit(CacheEventType.SET, {
        key: fullKey,
        tags,
        ttl: ttlSeconds,
        compressed,
        originalSize,
        compressedSize,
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
        this.updateStats("delete");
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
    return this.circuitBreaker.execute(
      async () => {
        const regex = new RegExp(pattern.replace(/\*/g, ".*"));
        const keys: string[] = [];

        for (const key of this.cache.keys()) {
          if (regex.test(key)) {
            keys.push(key.replace(this.prefix, ""));
          }
        }

        return keys;
      },
      async () => [],
    );
  }

  async invalidateByTag(tag: string): Promise<number> {
    return this.circuitBreaker.execute(
      async () => {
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
      },
      async () => 0,
    );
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
      averageGetTime:
        this.stats.getCount > 0
          ? this.stats.totalGetTime / this.stats.getCount
          : 0,
      averageSetTime:
        this.stats.setCount > 0
          ? this.stats.totalSetTime / this.stats.setCount
          : 0,
      errorRate:
        this.stats.totalOperations > 0
          ? this.stats.errors / this.stats.totalOperations
          : 0,
      circuitBreakerState: this.circuitBreaker.getState(),
      totalOperations: this.stats.totalOperations,
      compressionSavings: this.stats.compressionSavings,
      evictions: this.stats.evictions,
      uptime,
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
      logger.error("Cache health check failed", {
        error: error instanceof Error ? error.message : "Unknown error",
      });
      return false;
    }
  }

  async preload<T>(
    key: string,
    loader: () => Promise<T>,
    ttlSeconds?: number,
    tags?: string[],
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }

    const value = await loader();
    await this.set(key, value, ttlSeconds, tags);
    return value;
  }

  async getOrSet<T>(
    key: string,
    loader: () => Promise<T>,
    ttlSeconds?: number,
    tags?: string[],
  ): Promise<T> {
    return this.preload(key, loader, ttlSeconds, tags);
  }

  async mget<T>(keys: string[]): Promise<(T | null)[]> {
    return Promise.all(keys.map((key) => this.get<T>(key)));
  }

  async mset<T>(
    entries: Array<{
      key: string;
      value: T;
      ttlSeconds?: number;
      tags?: string[];
    }>,
  ): Promise<void> {
    await Promise.all(
      entries.map((entry) =>
        this.set(entry.key, entry.value, entry.ttlSeconds, entry.tags),
      ),
    );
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
      item.expires = Date.now() + ttlSeconds * 1000;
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
    logger.info("Cache warmup initiated", { patterns });
  }

  private removeFromTagMaps(key: string, tags?: string[]): void {
    if (!tags) return;

    tags.forEach((tag) => {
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
      totalSize += Buffer.byteLength(key, "utf8");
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
      logger.debug("Cleaned up expired cache items", { cleaned });
    }
  }

  private setupEventListeners(): void {
    if (!this.metricsEnabled) return;

    cacheEvents.on(CacheEventType.ERROR, (data) => {
      logger.error("Cache error", data);
    });

    cacheEvents.on(CacheEventType.CIRCUIT_BREAKER_OPEN, (data) => {
      logger.warn("Cache circuit breaker opened", data);
    });

    cacheEvents.on(CacheEventType.MEMORY_WARNING, (data) => {
      logger.warn("Cache memory usage warning", data);
    });

    cacheEvents.on(CacheEventType.PERFORMANCE_WARNING, (data) => {
      logger.warn("Cache performance warning", data);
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
      startTime: Date.now(),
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

/**
 * Redis Cache Implementation
 * Provides distributed caching using Redis
 */
class RedisCache implements Cache {
  private redis: any = null;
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
  private compressionEnabled: boolean;
  private compressionThreshold: number;
  private metricsEnabled: boolean;

  constructor(prefix = "honobp:", connectionOptions?: any) {
    this.prefix = prefix;
    this.compressionEnabled = env.CACHE_COMPRESSION_ENABLED;
    this.compressionThreshold = env.CACHE_COMPRESSION_THRESHOLD;
    this.metricsEnabled = env.CACHE_METRICS_ENABLED;
    this.circuitBreaker = new CircuitBreaker();

    // Initialize stats first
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
      startTime: Date.now(),
    };

    this.initializeRedis(connectionOptions);
  }

  private async initializeRedis(connectionOptions?: any): Promise<void> {
    try {
      // Try to import Redis client
      let Redis;
      try {
        Redis = require("ioredis");
      } catch (error) {
        logger.warn(
          "Redis client not available, falling back to memory cache",
          {
            error: error instanceof Error ? error.message : "Unknown error",
          },
        );
        return;
      }

      // Use provided connection options or defaults from environment
      const redisOptions = connectionOptions || {
        host: new URL(env.REDIS_URL).hostname,
        port: parseInt(new URL(env.REDIS_URL).port) || 6379,
        password: env.REDIS_PASSWORD,
        db: env.REDIS_DB || 0,
        retryDelayOnFailover: 100,
        maxRetriesPerRequest: 3,
        lazyConnect: true,
        keepAlive: 30000,
        family: 4,
        keyPrefix: this.prefix,
      };

      this.redis = new Redis(redisOptions);

      // Set up event listeners
      this.redis.on("connect", () => {
        logger.info("Redis cache connected successfully");
      });

      this.redis.on("error", (error: Error) => {
        logger.error("Redis cache error", {
          error: error.message,
          stack: error.stack,
        });
        this.updateStats("error");
      });

      this.redis.on("close", () => {
        logger.warn("Redis cache connection closed");
      });

      // Test the connection
      await this.redis.ping();
      logger.info("Redis cache initialized successfully");
    } catch (error) {
      logger.error("Failed to initialize Redis cache", {
        error: error instanceof Error ? error.message : "Unknown error",
      });
      this.redis = null;
    }
  }

  private getKey(key: string): string {
    return `${this.prefix}${key}`;
  }

  private shouldCompress(data: string): boolean {
    return this.compressionEnabled && data.length > this.compressionThreshold;
  }

  private compressData(data: string): {
    compressed: Buffer;
    originalSize: number;
    compressedSize: number;
  } {
    const originalSize = Buffer.byteLength(data, "utf8");
    const compressed = gzipSync(Buffer.from(data, "utf8"));
    const compressedSize = compressed.length;

    return { compressed, originalSize, compressedSize };
  }

  private decompressData(compressed: Buffer): string {
    return gunzipSync(compressed).toString("utf8");
  }

  private updateStats(
    operation: "hit" | "miss" | "set" | "delete" | "error",
    duration?: number,
  ): void {
    if (!this.metricsEnabled) return;

    this.stats.totalOperations++;

    switch (operation) {
      case "hit":
        this.stats.hits++;
        if (duration !== undefined) {
          this.stats.totalGetTime += duration;
          this.stats.getCount++;
        }
        break;
      case "miss":
        this.stats.misses++;
        if (duration !== undefined) {
          this.stats.totalGetTime += duration;
          this.stats.getCount++;
        }
        break;
      case "set":
        this.stats.sets++;
        if (duration !== undefined) {
          this.stats.totalSetTime += duration;
          this.stats.setCount++;
        }
        break;
      case "delete":
        this.stats.deletes++;
        break;
      case "error":
        this.stats.errors++;
        break;
    }

    // Update hit rate
    const totalGets = this.stats.hits + this.stats.misses;
    this.stats.hitRate = totalGets > 0 ? this.stats.hits / totalGets : 0;
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.redis) return null;

    const startTime = Date.now();

    try {
      return await this.circuitBreaker.execute(async () => {
        const fullKey = this.getKey(key);
        const result = await this.redis.get(fullKey);

        if (result === null) {
          this.updateStats("miss", Date.now() - startTime);
          return null;
        }

        let value: any;
        const data = JSON.parse(result);

        if (data.compressed) {
          const decompressed = this.decompressData(
            Buffer.from(data.value, "base64"),
          );
          value = JSON.parse(decompressed);
        } else {
          value = data.value;
        }

        this.updateStats("hit", Date.now() - startTime);

        cacheEvents.emit(CacheEventType.HIT, {
          key,
          value,
          tags: data.tags,
        });

        return value;
      });
    } catch (error) {
      this.updateStats("error", Date.now() - startTime);
      logger.error("Redis cache get error", {
        error: error instanceof Error ? error.message : "Unknown error",
        key,
      });

      cacheEvents.emit(CacheEventType.ERROR, {
        operation: "get",
        key,
        error,
      });

      return null;
    }
  }

  async set<T>(
    key: string,
    value: T,
    ttlSeconds?: number,
    tags?: string[],
  ): Promise<void> {
    if (!this.redis) return;

    const startTime = Date.now();

    try {
      await this.circuitBreaker.execute(async () => {
        const fullKey = this.getKey(key);
        const serialized = JSON.stringify(value);

        let dataToStore: any = {
          value,
          tags: tags || [],
          createdAt: Date.now(),
          compressed: false,
        };

        // Compress if the data is large enough
        if (this.shouldCompress(serialized)) {
          const { compressed, originalSize, compressedSize } =
            this.compressData(serialized);
          dataToStore = {
            value: compressed.toString("base64"),
            tags: tags || [],
            createdAt: Date.now(),
            compressed: true,
            originalSize,
            compressedSize,
          };
        }

        const serializedData = JSON.stringify(dataToStore);

        if (ttlSeconds && ttlSeconds > 0) {
          await this.redis.setex(fullKey, ttlSeconds, serializedData);
        } else {
          await this.redis.set(fullKey, serializedData);
        }

        // Store tag mappings if tags are provided
        if (tags && tags.length > 0) {
          const pipeline = this.redis.pipeline();
          for (const tag of tags) {
            const tagKey = `${this.prefix}tag:${tag}`;
            pipeline.sadd(tagKey, fullKey);
            if (ttlSeconds && ttlSeconds > 0) {
              pipeline.expire(tagKey, ttlSeconds + 300); // Add 5 minutes buffer
            }
          }
          await pipeline.exec();
        }

        this.updateStats("set", Date.now() - startTime);

        cacheEvents.emit(CacheEventType.SET, {
          key,
          value,
          ttlSeconds,
          tags,
        });
      });
    } catch (error) {
      this.updateStats("error", Date.now() - startTime);
      logger.error("Redis cache set error", {
        error: error instanceof Error ? error.message : "Unknown error",
        key,
      });

      cacheEvents.emit(CacheEventType.ERROR, {
        operation: "set",
        key,
        error,
      });
    }
  }

  async del(key: string): Promise<void> {
    if (!this.redis) return;

    try {
      await this.circuitBreaker.execute(async () => {
        const fullKey = this.getKey(key);
        await this.redis.del(fullKey);
        this.updateStats("delete");

        cacheEvents.emit(CacheEventType.DELETE, { key });
      });
    } catch (error) {
      this.updateStats("error");
      logger.error("Redis cache delete error", {
        error: error instanceof Error ? error.message : "Unknown error",
        key,
      });

      cacheEvents.emit(CacheEventType.ERROR, {
        operation: "delete",
        key,
        error,
      });
    }
  }

  async flush(): Promise<void> {
    if (!this.redis) return;

    try {
      await this.circuitBreaker.execute(async () => {
        // Delete all keys with our prefix
        const keys = await this.redis.keys(`${this.prefix}*`);
        if (keys.length > 0) {
          await this.redis.del(...keys);
        }

        cacheEvents.emit(CacheEventType.FLUSH, {});
      });
    } catch (error) {
      this.updateStats("error");
      logger.error("Redis cache flush error", {
        error: error instanceof Error ? error.message : "Unknown error",
      });

      cacheEvents.emit(CacheEventType.ERROR, {
        operation: "flush",
        error,
      });
    }
  }

  async keys(pattern: string): Promise<string[]> {
    if (!this.redis) return [];

    try {
      return await this.circuitBreaker.execute(async () => {
        const fullPattern = this.getKey(pattern);
        const keys = await this.redis.keys(fullPattern);
        return keys.map((key: string) => key.replace(this.prefix, ""));
      });
    } catch (error) {
      logger.error("Redis cache keys error", {
        error: error instanceof Error ? error.message : "Unknown error",
        pattern,
      });
      return [];
    }
  }

  async invalidateByTag(tag: string): Promise<number> {
    if (!this.redis) return 0;

    try {
      return await this.circuitBreaker.execute(async () => {
        const tagKey = `${this.prefix}tag:${tag}`;
        const keys = await this.redis.smembers(tagKey);

        if (keys.length === 0) return 0;

        // Delete all keys associated with this tag
        const pipeline = this.redis.pipeline();
        for (const key of keys) {
          pipeline.del(key);
        }
        // Delete the tag set itself
        pipeline.del(tagKey);

        await pipeline.exec();

        cacheEvents.emit(CacheEventType.INVALIDATE_TAG, {
          tag,
          count: keys.length,
        });

        return keys.length;
      });
    } catch (error) {
      this.updateStats("error");
      logger.error("Redis cache invalidateByTag error", {
        error: error instanceof Error ? error.message : "Unknown error",
        tag,
      });

      cacheEvents.emit(CacheEventType.ERROR, {
        operation: "invalidateByTag",
        tag,
        error,
      });

      return 0;
    }
  }

  getStats(): CacheStats {
    const uptime = Date.now() - this.stats.startTime;

    return {
      hits: this.stats.hits,
      misses: this.stats.misses,
      sets: this.stats.sets,
      deletes: this.stats.deletes,
      hitRate: this.stats.hitRate,
      averageGetTime:
        this.stats.getCount > 0
          ? this.stats.totalGetTime / this.stats.getCount
          : 0,
      averageSetTime:
        this.stats.setCount > 0
          ? this.stats.totalSetTime / this.stats.setCount
          : 0,
      errorRate:
        this.stats.totalOperations > 0
          ? this.stats.errors / this.stats.totalOperations
          : 0,
      circuitBreakerState: this.circuitBreaker.getState(),
      totalOperations: this.stats.totalOperations,
      compressionSavings: this.stats.compressionSavings,
      evictions: this.stats.evictions,
      uptime,
    };
  }

  async healthCheck(): Promise<boolean> {
    if (!this.redis) return false;

    try {
      const result = await this.redis.ping();
      return result === "PONG";
    } catch (error) {
      logger.error("Redis health check failed", {
        error: error instanceof Error ? error.message : "Unknown error",
      });
      return false;
    }
  }

  async preload<T>(
    key: string,
    loader: () => Promise<T>,
    ttlSeconds?: number,
    tags?: string[],
  ): Promise<T> {
    const existingValue = await this.get<T>(key);
    if (existingValue !== null) {
      return existingValue;
    }

    const value = await loader();
    await this.set(key, value, ttlSeconds, tags);
    return value;
  }

  async getOrSet<T>(
    key: string,
    loader: () => Promise<T>,
    ttlSeconds?: number,
    tags?: string[],
  ): Promise<T> {
    return this.preload(key, loader, ttlSeconds, tags);
  }

  async mget<T>(keys: string[]): Promise<(T | null)[]> {
    if (!this.redis || keys.length === 0) return [];

    try {
      return await this.circuitBreaker.execute(async () => {
        const fullKeys = keys.map((key) => this.getKey(key));
        const results = await this.redis.mget(...fullKeys);

        return results.map((result: string | null) => {
          if (result === null) return null;

          try {
            const data = JSON.parse(result);
            if (data.compressed) {
              const decompressed = this.decompressData(
                Buffer.from(data.value, "base64"),
              );
              return JSON.parse(decompressed);
            }
            return data.value;
          } catch (error) {
            logger.error("Error parsing cached value in mget", {
              error: error instanceof Error ? error.message : "Unknown error",
            });
            return null;
          }
        });
      });
    } catch (error) {
      logger.error("Redis cache mget error", {
        error: error instanceof Error ? error.message : "Unknown error",
        keys,
      });
      return keys.map(() => null);
    }
  }

  async mset<T>(
    entries: Array<{
      key: string;
      value: T;
      ttlSeconds?: number;
      tags?: string[];
    }>,
  ): Promise<void> {
    if (!this.redis || entries.length === 0) return;

    try {
      await this.circuitBreaker.execute(async () => {
        const pipeline = this.redis.pipeline();

        for (const entry of entries) {
          const fullKey = this.getKey(entry.key);
          const serialized = JSON.stringify(entry.value);

          let dataToStore: any = {
            value: entry.value,
            tags: entry.tags || [],
            createdAt: Date.now(),
            compressed: false,
          };

          // Compress if the data is large enough
          if (this.shouldCompress(serialized)) {
            const { compressed, originalSize, compressedSize } =
              this.compressData(serialized);
            dataToStore = {
              value: compressed.toString("base64"),
              tags: entry.tags || [],
              createdAt: Date.now(),
              compressed: true,
              originalSize,
              compressedSize,
            };
          }

          const serializedData = JSON.stringify(dataToStore);

          if (entry.ttlSeconds && entry.ttlSeconds > 0) {
            pipeline.setex(fullKey, entry.ttlSeconds, serializedData);
          } else {
            pipeline.set(fullKey, serializedData);
          }

          // Store tag mappings if tags are provided
          if (entry.tags && entry.tags.length > 0) {
            for (const tag of entry.tags) {
              const tagKey = `${this.prefix}tag:${tag}`;
              pipeline.sadd(tagKey, fullKey);
              if (entry.ttlSeconds && entry.ttlSeconds > 0) {
                pipeline.expire(tagKey, entry.ttlSeconds + 300);
              }
            }
          }
        }

        await pipeline.exec();
      });
    } catch (error) {
      logger.error("Redis cache mset error", {
        error: error instanceof Error ? error.message : "Unknown error",
        entryCount: entries.length,
      });
    }
  }

  async exists(key: string): Promise<boolean> {
    if (!this.redis) return false;

    try {
      return await this.circuitBreaker.execute(async () => {
        const fullKey = this.getKey(key);
        const result = await this.redis.exists(fullKey);
        return result === 1;
      });
    } catch (error) {
      logger.error("Redis cache exists error", {
        error: error instanceof Error ? error.message : "Unknown error",
        key,
      });
      return false;
    }
  }

  async ttl(key: string): Promise<number> {
    if (!this.redis) return -1;

    try {
      return await this.circuitBreaker.execute(async () => {
        const fullKey = this.getKey(key);
        return await this.redis.ttl(fullKey);
      });
    } catch (error) {
      logger.error("Redis cache ttl error", {
        error: error instanceof Error ? error.message : "Unknown error",
        key,
      });
      return -1;
    }
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    if (!this.redis) return;

    try {
      await this.circuitBreaker.execute(async () => {
        const fullKey = this.getKey(key);
        await this.redis.expire(fullKey, ttlSeconds);
      });
    } catch (error) {
      logger.error("Redis cache expire error", {
        error: error instanceof Error ? error.message : "Unknown error",
        key,
        ttlSeconds,
      });
    }
  }

  async getSize(): Promise<number> {
    if (!this.redis) return 0;

    try {
      return await this.circuitBreaker.execute(async () => {
        const keys = await this.redis.keys(`${this.prefix}*`);
        return keys.length;
      });
    } catch (error) {
      logger.error("Redis cache getSize error", {
        error: error instanceof Error ? error.message : "Unknown error",
      });
      return 0;
    }
  }

  async warmup(patterns: string[]): Promise<void> {
    // Redis doesn't need explicit warmup like memory cache
    // This could be implemented to preload frequently accessed keys
    logger.info("Redis cache warmup requested", { patterns });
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
      startTime: Date.now(),
    };
  }

  destroy(): void {
    if (this.redis) {
      this.redis.disconnect();
      this.redis = null;
    }
  }
}

// Cache factory function with enhanced configuration
export function getCache(namespace?: string): Cache {
  if (!env.CACHE_ENABLED) {
    // Return a no-op cache implementation
    return {
      async get() {
        return null;
      },
      async set() {
        return;
      },
      async del() {
        return;
      },
      async flush() {
        return;
      },
      async keys() {
        return [];
      },
      async invalidateByTag() {
        return 0;
      },
      getStats() {
        return {
          hits: 0,
          misses: 0,
          sets: 0,
          deletes: 0,
          hitRate: 0,
          totalOperations: 0,
          uptime: 0,
        };
      },
      async healthCheck() {
        return true;
      },
      async preload(key, loader) {
        return loader();
      },
      async getOrSet(key, loader) {
        return loader();
      },
      async mget() {
        return [];
      },
      async mset() {
        return;
      },
      async exists() {
        return false;
      },
      async ttl() {
        return -1;
      },
      async expire() {
        return;
      },
      async getSize() {
        return 0;
      },
      async warmup() {
        return;
      },
    };
  }

  const prefix = namespace
    ? `${env.CACHE_PREFIX}${namespace}:`
    : env.CACHE_PREFIX;

  // Choose cache implementation based on configuration
  if (env.CACHE_TYPE === "redis") {
    return new RedisCache(prefix);
  } else {
    return new MemoryCache(prefix);
  }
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
process.on("SIGTERM", () => {
  if (defaultCache instanceof MemoryCache) {
    defaultCache.destroy();
  }
});

process.on("SIGINT", () => {
  if (defaultCache instanceof MemoryCache) {
    defaultCache.destroy();
  }
});

// Enhanced cache warming strategies
export class CacheWarmingManager {
  private warmingJobs: Map<string, NodeJS.Timeout> = new Map();
  private warmingStrategies: Map<string, WarmingStrategy> = new Map();
  private isWarming = false;
  private warmingStats = {
    totalWarmed: 0,
    lastWarmTime: 0,
    errors: 0,
    avgWarmTime: 0,
    warmingHistory: [] as Array<{
      timestamp: number;
      pattern: string;
      count: number;
      duration: number;
    }>,
  };

  constructor(private cache: Cache) {}

  /**
   * Register a warming strategy for a specific pattern
   */
  registerStrategy(pattern: string, strategy: WarmingStrategy): void {
    this.warmingStrategies.set(pattern, strategy);
    logger.info("Cache warming strategy registered", {
      pattern,
      priority: strategy.priority,
    });
  }

  /**
   * Start warming cache based on registered strategies
   */
  async startIntelligentWarming(): Promise<void> {
    if (this.isWarming) {
      logger.warn("Cache warming already in progress");
      return;
    }

    this.isWarming = true;
    logger.info("Starting intelligent cache warming");

    // Register default strategies
    this.registerDefaultStrategies();

    // Start warming jobs for each strategy
    for (const [pattern, strategy] of this.warmingStrategies.entries()) {
      this.scheduleWarming(pattern, strategy);
    }

    cacheEvents.emit(CacheEventType.WARMUP, {
      type: "start",
      strategies: this.warmingStrategies.size,
    });
  }

  /**
   * Register default warming strategies
   */
  private registerDefaultStrategies(): void {
    // High priority: User sessions and auth data
    this.registerStrategy("auth:*", {
      interval: 2 * 60 * 1000, // 2 minutes
      batchSize: 100,
      priority: "high",
      loader: async () => {
        await this.warmAuthData();
      },
    });

    // Medium priority: Tenant configurations
    this.registerStrategy("tenant:*", {
      interval: 5 * 60 * 1000, // 5 minutes
      batchSize: 50,
      priority: "medium",
      loader: async () => {
        await this.warmTenantData();
      },
    });

    // Medium priority: Role and permission data
    this.registerStrategy("rbac:*", {
      interval: 10 * 60 * 1000, // 10 minutes
      batchSize: 200,
      priority: "medium",
      loader: async () => {
        await this.warmRbacData();
      },
    });

    // Low priority: System metrics and health data
    this.registerStrategy("system:*", {
      interval: 30 * 60 * 1000, // 30 minutes
      batchSize: 20,
      priority: "low",
      loader: async () => {
        await this.warmSystemData();
      },
    });
  }

  /**
   * Warm authentication related data
   */
  private async warmAuthData(): Promise<void> {
    const startTime = Date.now();
    let warmedCount = 0;

    try {
      // Warm JWT verification keys
      const jwtKeys = ["jwt:public_key", "jwt:private_key"];
      for (const key of jwtKeys) {
        if (!(await this.cache.exists(key))) {
          // These would typically be loaded from environment or secure storage
          await this.cache.set(key, "placeholder", 3600, ["auth", "jwt"]);
          warmedCount++;
        }
      }

      // Warm session validation patterns
      const sessionPatterns = await this.cache.keys("session:*");
      const expiredSessions = [];

      for (const sessionKey of sessionPatterns) {
        const ttl = await this.cache.ttl(sessionKey);
        if (ttl < 300) {
          // Less than 5 minutes left
          expiredSessions.push(sessionKey);
        }
      }

      // Clean up expired sessions
      if (expiredSessions.length > 0) {
        await Promise.all(expiredSessions.map((key) => this.cache.del(key)));
        logger.debug("Cleaned up expired sessions", {
          count: expiredSessions.length,
        });
      }

      this.recordWarmingStats("auth:*", warmedCount, Date.now() - startTime);
    } catch (error) {
      this.warmingStats.errors++;
      logger.error("Auth data warming failed", { error });
    }
  }

  /**
   * Warm tenant configuration data
   */
  private async warmTenantData(): Promise<void> {
    const startTime = Date.now();
    let warmedCount = 0;

    try {
      // Warm tenant feature flags
      const tenantKeys = await this.cache.keys("tenant:*:features");
      const staleFeatures = [];

      for (const key of tenantKeys) {
        const ttl = await this.cache.ttl(key);
        if (ttl < 600) {
          // Less than 10 minutes left
          staleFeatures.push(key);
        }
      }

      // Refresh stale tenant features
      for (const key of staleFeatures) {
        const tenantId = key.match(/tenant:([^:]+):features/)?.[1];
        if (tenantId) {
          // This would integrate with tenant service to reload features
          await this.cache.set(key, { refreshed: true }, 3600, [
            "tenant",
            "features",
          ]);
          warmedCount++;
        }
      }

      // Warm tenant settings
      const settingsKeys = await this.cache.keys("tenant:*:settings");
      for (const key of settingsKeys) {
        const exists = await this.cache.exists(key);
        if (!exists) {
          const tenantId = key.match(/tenant:([^:]+):settings/)?.[1];
          if (tenantId) {
            await this.cache.set(key, { warmed: true }, 3600, [
              "tenant",
              "settings",
            ]);
            warmedCount++;
          }
        }
      }

      this.recordWarmingStats("tenant:*", warmedCount, Date.now() - startTime);
    } catch (error) {
      this.warmingStats.errors++;
      logger.error("Tenant data warming failed", { error });
    }
  }

  /**
   * Warm role-based access control data
   */
  private async warmRbacData(): Promise<void> {
    const startTime = Date.now();
    let warmedCount = 0;

    try {
      // Warm permission hierarchies
      const permissionKeys = await this.cache.keys("permission:*");
      const roleKeys = await this.cache.keys("role:*");

      // Check for stale permission data
      for (const key of permissionKeys) {
        const ttl = await this.cache.ttl(key);
        if (ttl < 1800) {
          // Less than 30 minutes left
          await this.cache.expire(key, 3600); // Extend TTL
          warmedCount++;
        }
      }

      // Warm role hierarchies
      for (const key of roleKeys) {
        const exists = await this.cache.exists(key);
        if (!exists) {
          const roleId = key.match(/role:([^:]+)/)?.[1];
          if (roleId) {
            await this.cache.set(key, { warmed: true }, 3600, ["role", "rbac"]);
            warmedCount++;
          }
        }
      }

      this.recordWarmingStats("rbac:*", warmedCount, Date.now() - startTime);
    } catch (error) {
      this.warmingStats.errors++;
      logger.error("RBAC data warming failed", { error });
    }
  }

  /**
   * Warm system data like metrics and health checks
   */
  private async warmSystemData(): Promise<void> {
    const startTime = Date.now();
    let warmedCount = 0;

    try {
      // Warm system health data
      const healthKey = "system:health";
      const healthData = {
        timestamp: Date.now(),
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        cache: this.cache.getStats(),
      };

      await this.cache.set(healthKey, healthData, 300, ["system", "health"]);
      warmedCount++;

      // Warm cache statistics
      const statsKey = "system:cache_stats";
      const cacheStats = this.cache.getStats();
      await this.cache.set(statsKey, cacheStats, 60, ["system", "stats"]);
      warmedCount++;

      // Clean up old warming history
      if (this.warmingStats.warmingHistory.length > 100) {
        this.warmingStats.warmingHistory =
          this.warmingStats.warmingHistory.slice(-50);
      }

      this.recordWarmingStats("system:*", warmedCount, Date.now() - startTime);
    } catch (error) {
      this.warmingStats.errors++;
      logger.error("System data warming failed", { error });
    }
  }

  /**
   * Record warming statistics
   */
  private recordWarmingStats(
    pattern: string,
    count: number,
    duration: number,
  ): void {
    this.warmingStats.totalWarmed += count;
    this.warmingStats.lastWarmTime = Date.now();
    this.warmingStats.avgWarmTime =
      (this.warmingStats.avgWarmTime + duration) / 2;

    this.warmingStats.warmingHistory.push({
      timestamp: Date.now(),
      pattern,
      count,
      duration,
    });

    cacheEvents.emit(CacheEventType.WARMUP, {
      pattern,
      count,
      duration,
      totalWarmed: this.warmingStats.totalWarmed,
    });
  }

  /**
   * Schedule warming for a specific strategy
   */
  private scheduleWarming(pattern: string, strategy: WarmingStrategy): void {
    const job = setInterval(async () => {
      try {
        await strategy.loader();
        logger.debug("Cache warming completed", {
          pattern,
          priority: strategy.priority,
        });
      } catch (error) {
        this.warmingStats.errors++;
        logger.error("Cache warming failed", { pattern, error });
        cacheEvents.emit(CacheEventType.ERROR, { pattern, error });
      }
    }, strategy.interval);

    this.warmingJobs.set(pattern, job);
    logger.info("Cache warming scheduled", {
      pattern,
      interval: strategy.interval,
    });
  }

  /**
   * Get warming statistics
   */
  getWarmingStats() {
    return {
      ...this.warmingStats,
      isWarming: this.isWarming,
      activeStrategies: this.warmingStrategies.size,
      activeJobs: this.warmingJobs.size,
    };
  }

  /**
   * Manually trigger warming for a specific pattern
   */
  async triggerWarming(pattern: string): Promise<void> {
    const strategy = this.warmingStrategies.get(pattern);
    if (!strategy) {
      throw new Error(`No warming strategy found for pattern: ${pattern}`);
    }

    logger.info("Manually triggering cache warming", { pattern });
    await strategy.loader();
  }

  /**
   * Stop all warming jobs
   */
  stopWarming(): void {
    this.warmingJobs.forEach((job, pattern) => {
      clearInterval(job);
      logger.debug("Stopped warming job", { pattern });
    });

    this.warmingJobs.clear();
    this.isWarming = false;

    logger.info("Cache warming stopped");
    cacheEvents.emit(CacheEventType.WARMUP, { type: "stop" });
  }

  /**
   * Update warming strategy
   */
  updateStrategy(pattern: string, strategy: Partial<WarmingStrategy>): void {
    const existing = this.warmingStrategies.get(pattern);
    if (!existing) {
      throw new Error(`No warming strategy found for pattern: ${pattern}`);
    }

    const updated = { ...existing, ...strategy };
    this.warmingStrategies.set(pattern, updated);

    // Restart the job with new settings
    const job = this.warmingJobs.get(pattern);
    if (job) {
      clearInterval(job);
      this.scheduleWarming(pattern, updated);
    }

    logger.info("Cache warming strategy updated", {
      pattern,
      changes: Object.keys(strategy),
    });
  }
}

interface WarmingStrategy {
  interval: number;
  batchSize?: number;
  priority: "high" | "medium" | "low";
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
    ttlSeconds?: number,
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
        const cacheEntries = Array.from(fallbackResults.entries()).map(
          ([key, value]) => ({
            key,
            value,
            ttlSeconds,
            tags: [`batch_loaded:${Date.now()}`],
          }),
        );

        await this.cache.mset(cacheEntries);

        // Add to results
        fallbackResults.forEach((value, key) => {
          results.set(key, value);
        });
      } catch (error) {
        logger.error("Batch fallback loading failed", { missingKeys, error });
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
      keys.forEach((key) => allKeys.add(key));
    }

    // Also find dependent keys
    const dependentKeys = await this.findDependentKeys(Array.from(allKeys));
    dependentKeys.forEach((key) => allKeys.add(key));

    // Batch delete
    const batchSize = 100;
    const keyArray = Array.from(allKeys);

    for (let i = 0; i < keyArray.length; i += batchSize) {
      const batch = keyArray.slice(i, i + batchSize);
      await Promise.all(batch.map((key) => this.cache.del(key)));
      totalInvalidated += batch.length;
    }

    return totalInvalidated;
  }

  private async findDependentKeys(keys: string[]): Promise<string[]> {
    const dependentKeys: string[] = [];

    // Define dependency patterns
    const dependencyRules = [
      // User permissions depend on user roles
      {
        from: /^user_roles:(.+)$/,
        to: (match: RegExpMatchArray) => `user_permissions:${match[1]}`,
      },
      // Role permissions depend on role hierarchy
      {
        from: /^role_hierarchy:(.+)$/,
        to: (match: RegExpMatchArray) => `role_permissions:${match[1]}`,
      },
      // Tenant configs affect user permissions in that tenant
      {
        from: /^tenant_config:(.+)$/,
        to: (match: RegExpMatchArray) => `tenant_users:${match[1]}`,
      },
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
    this.addRule("user_updated", [
      { pattern: "user_permissions:*", condition: (data) => data["userId"] },
      { pattern: "user_roles:*", condition: (data) => data["userId"] },
      { pattern: "user_profile:*", condition: (data) => data["userId"] },
    ]);

    // Role-related invalidations
    this.addRule("role_updated", [
      { pattern: "role_permissions:*", condition: (data) => data["roleId"] },
      { pattern: "role_hierarchy:*", condition: (data) => data["tenantId"] },
      {
        pattern: "user_permissions:*",
        condition: (data) => data["affectedUsers"],
      },
    ]);

    // Permission-related invalidations
    this.addRule("permission_updated", [
      {
        pattern: "user_permissions:*",
        condition: (data) => data["affectedUsers"],
      },
      {
        pattern: "role_permissions:*",
        condition: (data) => data["affectedRoles"],
      },
    ]);

    // Tenant-related invalidations
    this.addRule("tenant_updated", [
      { pattern: "tenant_config:*", condition: (data) => data["tenantId"] },
      { pattern: "tenant_features:*", condition: (data) => data["tenantId"] },
      { pattern: "tenant_users:*", condition: (data) => data["tenantId"] },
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

        logger.debug("Cache invalidation executed", {
          event,
          pattern: rule.pattern,
          invalidated,
          data,
        });
      } catch (error) {
        logger.error("Cache invalidation failed", {
          event,
          pattern: rule.pattern,
          error,
          data,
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
