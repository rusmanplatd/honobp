import type { Context } from 'hono';
import { db } from '../db';
import { sql } from 'drizzle-orm';
import { env } from '../config/env';
import { logger } from '../utils/observability';
import { z } from 'zod';
import { getCache } from '../utils/cache';
import { cacheMonitor } from '../utils/cache-monitor';

// Health check component status types
type HealthStatus = 'healthy' | 'degraded' | 'unhealthy';

// Health check component interface
interface HealthComponent {
  status: HealthStatus;
  details?: Record<string, any>;
  error?: string;
}

// Health check response interface
interface HealthResponse {
  status: HealthStatus;
  timestamp: string;
  version: string;
  uptime: number;
  components: Record<string, HealthComponent>;
  environment: string;
}

// Get the application version from package.json
const appVersion = env.APP_VERSION || '1.0.0';
const startTime = Date.now();

// Schema definitions for OpenAPI documentation
export const healthResponseSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'unhealthy']),
  timestamp: z.string(),
  version: z.string(),
  uptime: z.number(),
  components: z.record(z.object({
    status: z.enum(['healthy', 'degraded', 'unhealthy']),
    details: z.record(z.any()).optional(),
    error: z.string().optional()
  })),
  environment: z.string()
});

export const livenessResponseSchema = z.object({
  status: z.enum(['alive', 'down']),
  uptime: z.number(),
  timestamp: z.string()
});

export const readinessResponseSchema = z.object({
  status: z.enum(['ready', 'not-ready']),
  timestamp: z.string(),
  details: z.record(z.object({
    status: z.enum(['ready', 'not-ready']),
    message: z.string().optional()
  }))
});

/**
 * Check database health
 */
async function checkDatabaseHealth(): Promise<HealthComponent> {
  try {
    // Execute a simple query to check database connectivity
    await db.execute(sql`SELECT 1`);
    
    return {
      status: 'healthy',
      details: {
        connectionPool: {
          idle: 0,
          total: 1,
          waiting: 0
        }
      }
    };
  } catch (error) {
    logger.error('Database health check failed', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return {
      status: 'unhealthy',
      error: error instanceof Error ? error.message : 'Database connection failed'
    };
  }
}

/**
 * Check Redis health
 */
async function checkRedisHealth(): Promise<HealthComponent> {
  try {
    if (!global.redisClient) {
      return {
        status: 'degraded',
        details: {
          available: false,
          reason: 'Redis client not initialized'
        }
      };
    }
    
    // Execute a simple ping to check Redis connectivity
    const pong = await global.redisClient.ping();
    
    return {
      status: pong === 'PONG' ? 'healthy' : 'degraded',
      details: {
        available: pong === 'PONG',
        response: pong
      }
    };
  } catch (error) {
    logger.error('Redis health check failed', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return {
      status: 'degraded', // Degraded instead of unhealthy since Redis is optional
      error: error instanceof Error ? error.message : 'Redis connection failed'
    };
  }
}

/**
 * Check cache health
 */
async function checkCacheHealth(): Promise<HealthComponent> {
  try {
    // Get cache stats
    const cache = getCache();
    const stats = cache.getStats();
    const monitorStats = cacheMonitor.getStats();
    
    // Check if cache is functioning properly
    let status: HealthStatus = 'healthy';
    let errorMessage: string | undefined;
    
    // If error rate is high, mark as degraded
    if (monitorStats.errors > 0) {
      const totalOps = monitorStats.hits + monitorStats.misses + monitorStats.sets + monitorStats.deletes;
      const errorRate = totalOps > 0 ? monitorStats.errors / totalOps : 0;
      
      if (errorRate > 0.05) { // More than 5% errors
        status = 'degraded';
        errorMessage = `High error rate: ${(errorRate * 100).toFixed(2)}%`;
      }
    }
    
    return {
      status,
      details: {
        type: cache.constructor.name,
        hitRate: stats.hitRate,
        hits: stats.hits,
        misses: stats.misses,
        size: stats.size || 'unknown',
        errors: monitorStats.errors
      },
      error: errorMessage
    };
  } catch (error) {
    logger.error('Cache health check failed', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return {
      status: 'degraded', // Degraded instead of unhealthy since cache failures should not bring down the app
      error: error instanceof Error ? error.message : 'Cache check failed'
    };
  }
}

/**
 * Check memory usage
 */
function checkMemoryHealth(): HealthComponent {
  try {
    const memoryUsage = process.memoryUsage();
    const maxHeapSize = memoryUsage.heapTotal;
    const usedHeap = memoryUsage.heapUsed;
    const heapUsagePercent = (usedHeap / maxHeapSize) * 100;
    
    // Consider memory usage healthy if below 85%, degraded if between 85% and 95%, unhealthy if above 95%
    let status: HealthStatus = 'healthy';
    
    if (heapUsagePercent > 95) {
      status = 'unhealthy';
    } else if (heapUsagePercent > 85) {
      status = 'degraded';
    }
    
    return {
      status,
      details: {
        heapTotal: formatBytes(maxHeapSize),
        heapUsed: formatBytes(usedHeap),
        heapUsagePercent: heapUsagePercent.toFixed(2) + '%',
        rss: formatBytes(memoryUsage.rss),
        external: formatBytes(memoryUsage.external)
      }
    };
  } catch (error) {
    return {
      status: 'degraded',
      error: error instanceof Error ? error.message : 'Memory check failed'
    };
  }
}

/**
 * Format bytes to human-readable format
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Get detailed health status
 */
export async function getHealth(c: Context) {
  // Run all health checks in parallel
  const [dbHealth, redisHealth, cacheHealth] = await Promise.all([
    checkDatabaseHealth(),
    checkRedisHealth(),
    checkCacheHealth()
  ]);
  
  // Check memory health
  const memoryHealth = checkMemoryHealth();
  
  // Determine overall status (unhealthy if any component is unhealthy)
  let overallStatus: HealthStatus = 'healthy';
  
  if (dbHealth.status === 'unhealthy') {
    overallStatus = 'unhealthy';
  } else if (dbHealth.status === 'degraded' || redisHealth.status === 'degraded' || 
             memoryHealth.status === 'degraded' || cacheHealth.status === 'degraded') {
    overallStatus = 'degraded';
  }
  
  // Build response
  const response: HealthResponse = {
    status: overallStatus,
    timestamp: new Date().toISOString(),
    version: appVersion,
    uptime: Math.floor((Date.now() - startTime) / 1000),
    environment: env.NODE_ENV,
    components: {
      database: dbHealth,
      redis: redisHealth,
      memory: memoryHealth,
      cache: cacheHealth
    }
  };
  
  // Set appropriate status code
  if (overallStatus === 'unhealthy') {
    return c.json(response, 503);
  }
  
  return c.json(response);
}

/**
 * Kubernetes liveness probe
 * Used to determine if the application is running
 */
export async function getLiveness(c: Context) {
  // For liveness, we only care if the application is running
  // We don't check external dependencies
  
  return c.json({
    status: 'ok',
    timestamp: new Date().toISOString()
  });
}

/**
 * Kubernetes readiness probe
 * Used to determine if the application can receive traffic
 */
export async function getReadiness(c: Context) {
  // For readiness, we check if the database is available
  const dbHealth = await checkDatabaseHealth();
  
  if (dbHealth.status === 'unhealthy') {
    return c.json({
      status: 'error',
      reason: 'Database connection failed',
      timestamp: new Date().toISOString()
    }, 503);
  }
  
  return c.json({
    status: 'ok',
    timestamp: new Date().toISOString()
  });
}

/**
 * Render health dashboard HTML
 */
export async function renderHealthDashboard(c: Context) {
  try {
    // Get health status
    const [dbHealth, redisHealth, cacheHealth] = await Promise.all([
      checkDatabaseHealth(),
      checkRedisHealth(),
      checkCacheHealth()
    ]);
    
    // Check memory health
    const memoryHealth = checkMemoryHealth();
    
    // Determine overall status
    let overallStatus: HealthStatus = 'healthy';
    
    if (dbHealth.status === 'unhealthy') {
      overallStatus = 'unhealthy';
    } else if (dbHealth.status === 'degraded' || redisHealth.status === 'degraded' || 
               memoryHealth.status === 'degraded' || cacheHealth.status === 'degraded') {
      overallStatus = 'degraded';
    }
    
    // Generate HTML
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Health Dashboard</title>
        <style>
          body { font-family: system-ui, sans-serif; margin: 0; padding: 20px; color: #333; }
          h1, h2 { margin-top: 0; }
          .dashboard { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 20px; }
          .card { background: #fff; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); padding: 20px; }
          .metric { display: flex; justify-content: space-between; margin-bottom: 10px; }
          .metric-name { font-weight: 500; }
          .metric-value { font-family: monospace; }
          .healthy { color: green; }
          .degraded { color: orange; }
          .unhealthy { color: red; }
          .status-badge {
            display: inline-block;
            padding: 4px 8px;
            border-radius: 4px;
            font-weight: bold;
            margin-left: 10px;
          }
          .status-badge.healthy { background: #d4edda; color: #155724; }
          .status-badge.degraded { background: #fff3cd; color: #856404; }
          .status-badge.unhealthy { background: #f8d7da; color: #721c24; }
        </style>
      </head>
      <body>
        <h1>Health Dashboard
          <span class="status-badge ${overallStatus}">${overallStatus.toUpperCase()}</span>
        </h1>
        <p>Last updated: ${new Date().toLocaleString()}</p>
        
        <div class="dashboard">
          <div class="card">
            <h2>System</h2>
            <div class="metric">
              <span class="metric-name">Version</span>
              <span class="metric-value">${appVersion}</span>
            </div>
            <div class="metric">
              <span class="metric-name">Environment</span>
              <span class="metric-value">${env.NODE_ENV}</span>
            </div>
            <div class="metric">
              <span class="metric-name">Uptime</span>
              <span class="metric-value">${formatUptime(Math.floor((Date.now() - startTime) / 1000))}</span>
            </div>
          </div>
          
          <div class="card">
            <h2>Database 
              <span class="status-badge ${dbHealth.status}">${dbHealth.status.toUpperCase()}</span>
            </h2>
            ${renderComponentDetails(dbHealth)}
          </div>
          
          <div class="card">
            <h2>Redis
              <span class="status-badge ${redisHealth.status}">${redisHealth.status.toUpperCase()}</span>
            </h2>
            ${renderComponentDetails(redisHealth)}
          </div>
          
          <div class="card">
            <h2>Cache
              <span class="status-badge ${cacheHealth.status}">${cacheHealth.status.toUpperCase()}</span>
            </h2>
            ${renderComponentDetails(cacheHealth)}
          </div>
          
          <div class="card">
            <h2>Memory
              <span class="status-badge ${memoryHealth.status}">${memoryHealth.status.toUpperCase()}</span>
            </h2>
            ${renderComponentDetails(memoryHealth)}
          </div>
        </div>
        
        <script>
          // Auto-refresh every 30 seconds
          setTimeout(() => {
            window.location.reload();
          }, 30000);
        </script>
      </body>
      </html>
    `;
    
    return c.html(html);
  } catch (error) {
    logger.error('Error rendering health dashboard', { error });
    return c.text('Error rendering health dashboard', 500);
  }
}

/**
 * Format uptime in human-readable format
 */
function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  seconds %= 86400;
  const hours = Math.floor(seconds / 3600);
  seconds %= 3600;
  const minutes = Math.floor(seconds / 60);
  seconds %= 60;
  
  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (seconds > 0 || parts.length === 0) parts.push(`${seconds}s`);
  
  return parts.join(' ');
}

/**
 * Render component details as HTML
 */
function renderComponentDetails(component: HealthComponent): string {
  let html = '';
  
  if (component.error) {
    html += `<div class="metric">
      <span class="metric-name">Error</span>
      <span class="metric-value unhealthy">${component.error}</span>
    </div>`;
  }
  
  if (component.details) {
    for (const [key, value] of Object.entries(component.details)) {
      if (typeof value === 'object' && value !== null) {
        html += `<div class="metric">
          <span class="metric-name">${key}</span>
          <span class="metric-value">${JSON.stringify(value)}</span>
        </div>`;
      } else {
        html += `<div class="metric">
          <span class="metric-name">${key}</span>
          <span class="metric-value">${value}</span>
        </div>`;
      }
    }
  }
  
  return html;
}

const simpleHealthResponseSchema = z.object({
  status: z.string(),
  timestamp: z.string(),
  reason: z.string().optional(),
});

// Create OpenAPIHono instance for health routes
