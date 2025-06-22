import { cacheMonitor } from './cache-monitor';
import { getCache } from './cache';
import { cacheConfig } from '../config/cache';
import { logger } from './observability';

/**
 * Cache dashboard for monitoring cache performance
 */
export class CacheDashboard {
  private static instance: CacheDashboard;
  private intervalId: NodeJS.Timeout | null = null;
  
  private constructor() {
    // Initialize dashboard
    if (cacheConfig.monitoring.enabled) {
      this.startMonitoring();
    }
  }
  
  /**
   * Get singleton instance
   */
  public static getInstance(): CacheDashboard {
    if (!CacheDashboard.instance) {
      CacheDashboard.instance = new CacheDashboard();
    }
    return CacheDashboard.instance;
  }
  
  /**
   * Start monitoring
   */
  public startMonitoring(): void {
    if (this.intervalId) {
      return;
    }
    
    const interval = cacheConfig.monitoring.collectInterval || 60000;
    
    this.intervalId = setInterval(() => {
      this.collectMetrics();
    }, interval);
    
    logger.info('Cache dashboard monitoring started', { interval });
  }
  
  /**
   * Stop monitoring
   */
  public stopMonitoring(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      logger.info('Cache dashboard monitoring stopped');
    }
  }
  
  /**
   * Collect metrics
   */
  private async collectMetrics(): Promise<void> {
    try {
      // Get cache instances for each namespace
      const namespaces = Object.keys(cacheConfig.strategies.namespaces);
      const caches = new Map();
      
      // Add default cache
      caches.set('default', getCache());
      
      // Add namespace caches
      for (const namespace of namespaces) {
        caches.set(namespace, getCache(namespace));
      }
      
      // Collect metrics for each cache
      for (const [namespace, cache] of caches.entries()) {
        const stats = cache.getStats();
        
        // Update cache size metric
        cacheMonitor.updateCacheSize(namespace, stats.size || 0);
        
        // Log stats if enabled
        if (cacheConfig.monitoring.logStats) {
          logger.debug('Cache stats', { 
            namespace, 
            hits: stats.hits, 
            misses: stats.misses, 
            hitRate: stats.hitRate.toFixed(2),
            size: stats.size
          });
        }
        
        // Check alert thresholds
        this.checkAlertThresholds(namespace, stats);
      }
    } catch (error) {
      logger.error('Error collecting cache metrics', { error });
    }
  }
  
  /**
   * Check alert thresholds
   */
  private checkAlertThresholds(namespace: string, stats: any): void {
    const thresholds = cacheConfig.monitoring.alertThresholds;
    
    // Check hit ratio
    if (stats.hitRate < thresholds.hitRatio && stats.hits + stats.misses > 100) {
      logger.warn('Cache hit ratio below threshold', {
        namespace,
        hitRatio: stats.hitRate.toFixed(2),
        threshold: thresholds.hitRatio,
        hits: stats.hits,
        misses: stats.misses
      });
    }
    
    // Check error rate
    const totalOps = stats.hits + stats.misses + stats.sets + stats.deletes;
    const errorRate = stats.errors / (totalOps || 1);
    
    if (errorRate > thresholds.errorRate && totalOps > 100) {
      logger.warn('Cache error rate above threshold', {
        namespace,
        errorRate: errorRate.toFixed(2),
        threshold: thresholds.errorRate,
        errors: stats.errors,
        totalOps
      });
    }
    
    // Check size
    if (stats.size && stats.size > thresholds.size) {
      logger.warn('Cache size above threshold', {
        namespace,
        size: stats.size,
        threshold: thresholds.size
      });
    }
  }
  
  /**
   * Generate HTML dashboard
   */
  public generateHtmlDashboard(): string {
    const namespaces = Object.keys(cacheConfig.strategies.namespaces);
    const stats = cacheMonitor.getStats();
    
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Cache Dashboard</title>
        <style>
          body { font-family: system-ui, sans-serif; margin: 0; padding: 20px; color: #333; }
          h1, h2 { margin-top: 0; }
          .dashboard { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 20px; }
          .card { background: #fff; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); padding: 20px; }
          .metric { display: flex; justify-content: space-between; margin-bottom: 10px; }
          .metric-name { font-weight: 500; }
          .metric-value { font-family: monospace; }
          .good { color: green; }
          .warning { color: orange; }
          .bad { color: red; }
          .progress-bar { height: 8px; background: #eee; border-radius: 4px; overflow: hidden; margin-top: 5px; }
          .progress-fill { height: 100%; background: linear-gradient(to right, #4CAF50, #8BC34A); }
          .table { width: 100%; border-collapse: collapse; margin-top: 20px; }
          .table th, .table td { text-align: left; padding: 8px; border-bottom: 1px solid #eee; }
          .table th { background: #f5f5f5; }
        </style>
      </head>
      <body>
        <h1>Cache Dashboard</h1>
        <p>Last updated: ${new Date().toLocaleString()}</p>
        
        <h2>Overall Statistics</h2>
        <div class="dashboard">
          <div class="card">
            <h3>Hit Rate</h3>
            <div class="metric">
              <span class="metric-name">Hit Rate</span>
              <span class="metric-value ${this.getStatusClass(stats.hitRatio, 0.8, 0.5)}">${(stats.hitRatio * 100).toFixed(1)}%</span>
            </div>
            <div class="progress-bar">
              <div class="progress-fill" style="width: ${stats.hitRatio * 100}%"></div>
            </div>
            <div class="metric">
              <span class="metric-name">Hits</span>
              <span class="metric-value">${stats.hits}</span>
            </div>
            <div class="metric">
              <span class="metric-name">Misses</span>
              <span class="metric-value">${stats.misses}</span>
            </div>
          </div>
          
          <div class="card">
            <h3>Operations</h3>
            <div class="metric">
              <span class="metric-name">Sets</span>
              <span class="metric-value">${stats.sets}</span>
            </div>
            <div class="metric">
              <span class="metric-name">Deletes</span>
              <span class="metric-value">${stats.deletes}</span>
            </div>
            <div class="metric">
              <span class="metric-name">Flushes</span>
              <span class="metric-value">${stats.flushes}</span>
            </div>
          </div>
          
          <div class="card">
            <h3>Errors</h3>
            <div class="metric">
              <span class="metric-name">Error Count</span>
              <span class="metric-value ${this.getStatusClass(stats.errors, 0, 10, true)}">${stats.errors}</span>
            </div>
            <div class="metric">
              <span class="metric-name">Error Rate</span>
              <span class="metric-value ${this.getStatusClass(stats.errors / (stats.hits + stats.misses + stats.sets + stats.deletes || 1), 0, 0.05, true)}">${((stats.errors / (stats.hits + stats.misses + stats.sets + stats.deletes || 1)) * 100).toFixed(2)}%</span>
            </div>
          </div>
        </div>
        
        <h2>Namespace Statistics</h2>
        <table class="table">
          <thead>
            <tr>
              <th>Namespace</th>
              <th>Hit Rate</th>
              <th>Hits</th>
              <th>Misses</th>
              <th>Sets</th>
              <th>Deletes</th>
              <th>Size</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>default</td>
              <td>${this.getNamespaceStats('default')}</td>
            </tr>
            ${namespaces.map(ns => `
              <tr>
                <td>${ns}</td>
                <td>${this.getNamespaceStats(ns)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        
        <h2>Configuration</h2>
        <div class="card">
          <div class="metric">
            <span class="metric-name">Enabled</span>
            <span class="metric-value">${cacheConfig.enabled ? 'Yes' : 'No'}</span>
          </div>
          <div class="metric">
            <span class="metric-name">Default TTL</span>
            <span class="metric-value">${cacheConfig.defaultTtl} seconds</span>
          </div>
          <div class="metric">
            <span class="metric-name">Redis URL</span>
            <span class="metric-value">${this.maskRedisUrl(cacheConfig.redis.url)}</span>
          </div>
          <div class="metric">
            <span class="metric-name">Monitoring Interval</span>
            <span class="metric-value">${cacheConfig.monitoring.collectInterval / 1000} seconds</span>
          </div>
        </div>
      </body>
      </html>
    `;
  }
  
  /**
   * Get namespace stats HTML
   */
  private getNamespaceStats(namespace: string): string {
    try {
      const cache = getCache(namespace);
      const stats = cache.getStats();
      
      return `
        <div class="metric">
          <span class="metric-name">Hit Rate</span>
          <span class="metric-value ${this.getStatusClass(stats.hitRate, 0.8, 0.5)}">${(stats.hitRate * 100).toFixed(1)}%</span>
        </div>
        <div class="metric">
          <span class="metric-name">Hits</span>
          <span class="metric-value">${stats.hits}</span>
        </div>
        <div class="metric">
          <span class="metric-name">Misses</span>
          <span class="metric-value">${stats.misses}</span>
        </div>
        <div class="metric">
          <span class="metric-name">Sets</span>
          <span class="metric-value">${stats.sets}</span>
        </div>
        <div class="metric">
          <span class="metric-name">Deletes</span>
          <span class="metric-value">${stats.deletes}</span>
        </div>
        <div class="metric">
          <span class="metric-name">Size</span>
          <span class="metric-value">${stats.size || 'Unknown'}</span>
        </div>
      `;
    } catch (error) {
      return `<span class="bad">Error: ${error instanceof Error ? error.message : 'Unknown error'}</span>`;
    }
  }
  
  /**
   * Get status class based on value and thresholds
   */
  private getStatusClass(value: number, goodThreshold: number, badThreshold: number, isReversed = false): string {
    if (isReversed) {
      if (value <= goodThreshold) return 'good';
      if (value >= badThreshold) return 'bad';
      return 'warning';
    } else {
      if (value >= goodThreshold) return 'good';
      if (value <= badThreshold) return 'bad';
      return 'warning';
    }
  }
  
  /**
   * Mask Redis URL for security
   */
  private maskRedisUrl(url: string): string {
    try {
      const redisUrl = new URL(url);
      
      // Mask password if present
      if (redisUrl.password) {
        redisUrl.password = '******';
      }
      
      return redisUrl.toString();
    } catch (error) {
      return url;
    }
  }
}

// Export singleton instance
export const cacheDashboard = CacheDashboard.getInstance(); 