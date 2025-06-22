import { cacheEvents, CacheEventType } from './cache';
import { logger } from './observability/logger';
import { register, Counter, Gauge, Histogram } from 'prom-client';
import { env } from '../config/env';

/**
 * Cache monitoring metrics
 */
export class CacheMonitor {
  private static instance: CacheMonitor;
  
  // Metrics
  private cacheHits: Counter;
  private cacheMisses: Counter;
  private cacheOperations: Counter;
  private cacheErrors: Counter;
  private cacheSize: Gauge;
  private cacheHitRatio: Gauge;
  private cacheLatency: Histogram;
  
  // Stats
  private stats = {
    hits: 0,
    misses: 0,
    sets: 0,
    deletes: 0,
    flushes: 0,
    errors: 0,
  };
  
  private constructor() {
    // Initialize metrics
    this.cacheHits = new Counter({
      name: 'honobp_cache_hits_total',
      help: 'Total number of cache hits',
      labelNames: ['prefix'],
    });
    
    this.cacheMisses = new Counter({
      name: 'honobp_cache_misses_total',
      help: 'Total number of cache misses',
      labelNames: ['prefix'],
    });
    
    this.cacheOperations = new Counter({
      name: 'honobp_cache_operations_total',
      help: 'Total number of cache operations',
      labelNames: ['operation', 'prefix'],
    });
    
    this.cacheErrors = new Counter({
      name: 'honobp_cache_errors_total',
      help: 'Total number of cache errors',
      labelNames: ['operation', 'prefix'],
    });
    
    this.cacheSize = new Gauge({
      name: 'honobp_cache_size',
      help: 'Current number of items in cache',
      labelNames: ['prefix'],
    });
    
    this.cacheHitRatio = new Gauge({
      name: 'honobp_cache_hit_ratio',
      help: 'Cache hit ratio (hits / total)',
      labelNames: ['prefix'],
    });
    
    this.cacheLatency = new Histogram({
      name: 'honobp_cache_operation_duration_seconds',
      help: 'Cache operation latency in seconds',
      labelNames: ['operation', 'prefix'],
      buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1],
    });
    
    // Register event listeners
    this.registerEventListeners();
    
    logger.info('Cache monitor initialized');
  }
  
  /**
   * Get singleton instance
   */
  public static getInstance(): CacheMonitor {
    if (!CacheMonitor.instance) {
      CacheMonitor.instance = new CacheMonitor();
    }
    return CacheMonitor.instance;
  }
  
  /**
   * Register cache event listeners
   */
  private registerEventListeners(): void {
    if (!env.METRICS_ENABLED) {
      return;
    }
    
    // Cache hit event
    cacheEvents.on(CacheEventType.HIT, (data: any) => {
      const prefix = data.prefix || 'default';
      this.cacheHits.inc({ prefix });
      this.stats.hits++;
      this.updateHitRatio(prefix);
    });
    
    // Cache miss event
    cacheEvents.on(CacheEventType.MISS, (data: any) => {
      const prefix = data.prefix || 'default';
      this.cacheMisses.inc({ prefix });
      this.stats.misses++;
      this.updateHitRatio(prefix);
    });
    
    // Cache set event
    cacheEvents.on(CacheEventType.SET, (data: any) => {
      const prefix = data.prefix || 'default';
      this.cacheOperations.inc({ operation: 'set', prefix });
      this.stats.sets++;
    });
    
    // Cache delete event
    cacheEvents.on(CacheEventType.DELETE, (data: any) => {
      const prefix = data.prefix || 'default';
      this.cacheOperations.inc({ operation: 'delete', prefix });
      this.stats.deletes++;
    });
    
    // Cache flush event
    cacheEvents.on(CacheEventType.FLUSH, (data: any) => {
      const prefix = data.prefix || 'default';
      this.cacheOperations.inc({ operation: 'flush', prefix });
      this.stats.flushes++;
      this.cacheSize.set({ prefix }, 0);
    });
    
    // Cache invalidate tag event
    cacheEvents.on(CacheEventType.INVALIDATE_TAG, (data: any) => {
      const prefix = data.prefix || 'default';
      this.cacheOperations.inc({ operation: 'invalidate_tag', prefix });
    });
    
    // Cache error event
    cacheEvents.on(CacheEventType.ERROR, (data: any) => {
      const prefix = data.prefix || 'default';
      const operation = data.operation || 'unknown';
      this.cacheErrors.inc({ operation, prefix });
      this.stats.errors++;
      
      logger.error('Cache operation error', { 
        operation, 
        prefix, 
        error: data.error 
      });
    });
    
    logger.debug('Cache event listeners registered');
  }
  
  /**
   * Update hit ratio metric
   */
  private updateHitRatio(prefix: string): void {
    const total = this.stats.hits + this.stats.misses;
    if (total > 0) {
      const ratio = this.stats.hits / total;
      this.cacheHitRatio.set({ prefix }, ratio);
    }
  }
  
  /**
   * Record cache operation latency
   */
  public recordLatency(operation: string, prefix: string, durationMs: number): void {
    if (!env.METRICS_ENABLED) {
      return;
    }
    
    this.cacheLatency.observe(
      { operation, prefix }, 
      durationMs / 1000 // Convert to seconds
    );
  }
  
  /**
   * Update cache size
   */
  public updateCacheSize(prefix: string, size: number): void {
    if (!env.METRICS_ENABLED) {
      return;
    }
    
    this.cacheSize.set({ prefix }, size);
  }
  
  /**
   * Get cache stats
   */
  public getStats(): any {
    const total = this.stats.hits + this.stats.misses;
    const hitRatio = total > 0 ? this.stats.hits / total : 0;
    
    return {
      ...this.stats,
      total,
      hitRatio,
    };
  }
}

// Initialize the cache monitor
export const cacheMonitor = CacheMonitor.getInstance(); 