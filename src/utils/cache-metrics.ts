import { Counter, Gauge, Histogram } from 'prom-client';
import { logger } from './observability';

// Initialize metrics
export const cacheMetrics = {
  // Counter for cache operations
  operations: new Counter({
    name: 'cache_operations_total',
    help: 'Total number of cache operations',
    labelNames: ['operation', 'namespace', 'result'] as const
  }),
  
  // Histogram for cache operation duration
  operationDuration: new Histogram({
    name: 'cache_operation_duration_seconds',
    help: 'Duration of cache operations in seconds',
    labelNames: ['operation', 'namespace'] as const,
    buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1]
  }),
  
  // Gauge for cache size
  size: new Gauge({
    name: 'cache_size_keys',
    help: 'Number of keys in cache',
    labelNames: ['namespace'] as const
  }),
  
  // Gauge for cache hit ratio
  hitRatio: new Gauge({
    name: 'cache_hit_ratio',
    help: 'Cache hit ratio (hits / total)',
    labelNames: ['namespace'] as const
  }),
  
  // Counter for evictions
  evictions: new Counter({
    name: 'cache_evictions_total',
    help: 'Total number of cache evictions',
    labelNames: ['namespace', 'reason'] as const
  })
};

// Cache stats tracking
export class CacheStats {
  private hits: Map<string, number> = new Map();
  private misses: Map<string, number> = new Map();
  private lastReset: number = Date.now();
  private resetInterval: number = 60 * 1000; // 1 minute
  
  constructor() {
    // Schedule periodic reset of hit ratio stats
    setInterval(() => this.resetOldStats(), this.resetInterval);
  }
  
  /**
   * Record a cache hit
   * @param namespace Cache namespace
   */
  recordHit(namespace: string): void {
    const current = this.hits.get(namespace) || 0;
    this.hits.set(namespace, current + 1);
    this.updateHitRatio(namespace);
  }
  
  /**
   * Record a cache miss
   * @param namespace Cache namespace
   */
  recordMiss(namespace: string): void {
    const current = this.misses.get(namespace) || 0;
    this.misses.set(namespace, current + 1);
    this.updateHitRatio(namespace);
  }
  
  /**
   * Update the hit ratio metric
   * @param namespace Cache namespace
   */
  private updateHitRatio(namespace: string): void {
    const hits = this.hits.get(namespace) || 0;
    const misses = this.misses.get(namespace) || 0;
    const total = hits + misses;
    
    if (total > 0) {
      const ratio = hits / total;
      cacheMetrics.hitRatio.set({ namespace }, ratio);
    }
  }
  
  /**
   * Reset stats that are older than the reset interval
   */
  private resetOldStats(): void {
    const now = Date.now();
    if (now - this.lastReset >= this.resetInterval) {
      logger.debug('Resetting cache stats');
      this.hits.clear();
      this.misses.clear();
      this.lastReset = now;
    }
  }
  
  /**
   * Get the current hit ratio for a namespace
   * @param namespace Cache namespace
   * @returns Hit ratio (0-1)
   */
  getHitRatio(namespace: string): number {
    const hits = this.hits.get(namespace) || 0;
    const misses = this.misses.get(namespace) || 0;
    const total = hits + misses;
    
    return total > 0 ? hits / total : 0;
  }
  
  /**
   * Get all cache stats
   * @returns Object with stats for all namespaces
   */
  getAllStats(): Record<string, { hits: number; misses: number; ratio: number }> {
    const stats: Record<string, { hits: number; misses: number; ratio: number }> = {};
    
    // Combine all namespaces from hits and misses
    const namespaces = new Set([
      ...Array.from(this.hits.keys()),
      ...Array.from(this.misses.keys())
    ]);
    
    // Calculate stats for each namespace
    for (const namespace of namespaces) {
      const hits = this.hits.get(namespace) || 0;
      const misses = this.misses.get(namespace) || 0;
      const total = hits + misses;
      const ratio = total > 0 ? hits / total : 0;
      
      stats[namespace] = { hits, misses, ratio };
    }
    
    return stats;
  }
}

// Singleton instance
export const cacheStats = new CacheStats(); 