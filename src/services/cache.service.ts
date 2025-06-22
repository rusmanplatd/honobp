import { getCache, cacheEvents, CacheEventType } from '../utils/cache';
import { cacheMonitor } from '../utils/cache-monitor';
import { logger } from '../utils/observability';
import { cacheConfig } from '../config/cache';

/**
 * Cache service provides a higher-level API for cache operations
 */
export class CacheService {
  private static instance: CacheService;
  private namespaces: Map<string, ReturnType<typeof getCache>> = new Map();
  
  private constructor() {
    // Initialize namespaces
    for (const [name, config] of Object.entries(cacheConfig.strategies.namespaces)) {
      this.namespaces.set(name, getCache(name));
    }
    
    logger.info('Cache service initialized');
  }
  
  /**
   * Get singleton instance
   */
  public static getInstance(): CacheService {
    if (!CacheService.instance) {
      CacheService.instance = new CacheService();
    }
    return CacheService.instance;
  }
  
  /**
   * Get cache for a specific namespace
   */
  public getNamespaceCache(namespace: string) {
    if (!this.namespaces.has(namespace)) {
      this.namespaces.set(namespace, getCache(namespace));
    }
    return this.namespaces.get(namespace)!;
  }
  
  /**
   * Get a cached item with timing measurement
   */
  public async get<T>(namespace: string, key: string): Promise<T | null> {
    const startTime = performance.now();
    const cache = this.getNamespaceCache(namespace);
    
    try {
      const result = await cache.get<T>(key);
      const duration = performance.now() - startTime;
      
      // Record latency
      cacheMonitor.recordLatency('get', namespace, duration);
      
      return result;
    } catch (error) {
      logger.error('Cache service get error', { namespace, key, error });
      return null;
    }
  }
  
  /**
   * Set a cached item with timing measurement
   */
  public async set<T>(
    namespace: string, 
    key: string, 
    value: T, 
    ttlSeconds?: number
  ): Promise<void> {
    const startTime = performance.now();
    const cache = this.getNamespaceCache(namespace);
    const nsConfig = cacheConfig.strategies.namespaces[namespace];
    
    // Use namespace TTL as default if available
    if (!ttlSeconds && nsConfig?.ttl) {
      ttlSeconds = nsConfig.ttl;
    }
    
    // Use namespace tags if available
    const tags = nsConfig?.tags || [];
    
    try {
      await cache.set(key, value, ttlSeconds, tags);
      const duration = performance.now() - startTime;
      
      // Record latency
      cacheMonitor.recordLatency('set', namespace, duration);
    } catch (error) {
      logger.error('Cache service set error', { namespace, key, error });
    }
  }
  
  /**
   * Delete a cached item with timing measurement
   */
  public async del(namespace: string, key: string): Promise<void> {
    const startTime = performance.now();
    const cache = this.getNamespaceCache(namespace);
    
    try {
      await cache.del(key);
      const duration = performance.now() - startTime;
      
      // Record latency
      cacheMonitor.recordLatency('del', namespace, duration);
    } catch (error) {
      logger.error('Cache service delete error', { namespace, key, error });
    }
  }
  
  /**
   * Invalidate cache by namespace and pattern
   */
  public async invalidate(namespace: string, pattern: string): Promise<number> {
    const startTime = performance.now();
    const cache = this.getNamespaceCache(namespace);
    
    try {
      const keys = await cache.keys(pattern);
      
      for (const key of keys) {
        await cache.del(key);
      }
      
      const duration = performance.now() - startTime;
      
      // Record latency
      cacheMonitor.recordLatency('invalidate', namespace, duration);
      
      return keys.length;
    } catch (error) {
      logger.error('Cache service invalidate error', { namespace, pattern, error });
      return 0;
    }
  }
  
  /**
   * Invalidate cache by tag
   */
  public async invalidateByTag(tag: string): Promise<number> {
    const startTime = performance.now();
    let totalInvalidated = 0;
    
    try {
      // Invalidate tag in all namespaces
      for (const [namespace, cache] of this.namespaces.entries()) {
        const count = await cache.invalidateByTag(tag);
        totalInvalidated += count;
        
        if (count > 0) {
          logger.debug(`Invalidated ${count} items with tag ${tag} in namespace ${namespace}`);
        }
      }
      
      const duration = performance.now() - startTime;
      
      // Record latency
      cacheMonitor.recordLatency('invalidateByTag', 'all', duration);
      
      return totalInvalidated;
    } catch (error) {
      logger.error('Cache service invalidateByTag error', { tag, error });
      return 0;
    }
  }
  
  /**
   * Invalidate cache for a specific operation
   * Uses predefined invalidation rules from cache config
   */
  public async invalidateOperation(operation: string): Promise<number> {
    const startTime = performance.now();
    let totalInvalidated = 0;
    
    try {
      // Check if operation has pattern invalidation rules
      const patterns = cacheConfig.invalidation[operation as keyof typeof cacheConfig.invalidation];
      if (Array.isArray(patterns)) {
        for (const pattern of patterns) {
          // Determine namespace from pattern if possible
          const namespaceMatch = pattern.match(/^([^:]+):/);
          const namespace = namespaceMatch ? namespaceMatch[1] : 'default';
          
          const count = await this.invalidate(namespace, pattern);
          totalInvalidated += count;
        }
      }
      
      // Check if operation has tag invalidation rules
      const tags = cacheConfig.invalidation.tags[operation as keyof typeof cacheConfig.invalidation.tags];
      if (Array.isArray(tags)) {
        for (const tag of tags) {
          const count = await this.invalidateByTag(tag);
          totalInvalidated += count;
        }
      }
      
      const duration = performance.now() - startTime;
      
      // Record latency
      cacheMonitor.recordLatency('invalidateOperation', operation, duration);
      
      return totalInvalidated;
    } catch (error) {
      logger.error('Cache service invalidateOperation error', { operation, error });
      return 0;
    }
  }
  
  /**
   * Get cache statistics for all namespaces
   */
  public getStats(): Record<string, any> {
    const stats: Record<string, any> = {};
    
    for (const [namespace, cache] of this.namespaces.entries()) {
      stats[namespace] = cache.getStats();
    }
    
    return stats;
  }
}

// Export singleton instance
export const cacheService = CacheService.getInstance(); 