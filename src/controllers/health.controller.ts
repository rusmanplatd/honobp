import type { Context } from 'hono';
import { db } from '../db';
import { sql } from 'drizzle-orm';
import { env } from '../config/env';
import { logger } from '../utils/observability';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';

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
const appVersion = process.env.npm_package_version || '1.0.0';
const startTime = Date.now();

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
  const [dbHealth, redisHealth] = await Promise.all([
    checkDatabaseHealth(),
    checkRedisHealth()
  ]);
  
  // Check memory health
  const memoryHealth = checkMemoryHealth();
  
  // Determine overall status (unhealthy if any component is unhealthy)
  let overallStatus: HealthStatus = 'healthy';
  
  if (dbHealth.status === 'unhealthy') {
    overallStatus = 'unhealthy';
  } else if (dbHealth.status === 'degraded' || redisHealth.status === 'degraded' || memoryHealth.status === 'degraded') {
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
      memory: memoryHealth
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

// Define health response schema for OpenAPI
const healthResponseSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'unhealthy']),
  timestamp: z.string(),
  version: z.string(),
  uptime: z.number(),
  environment: z.string(),
  components: z.record(
    z.object({
      status: z.enum(['healthy', 'degraded', 'unhealthy']),
      details: z.record(z.any()).optional(),
      error: z.string().optional(),
    })
  ),
});

const simpleHealthResponseSchema = z.object({
  status: z.string(),
  timestamp: z.string(),
  reason: z.string().optional(),
});

// Create OpenAPIHono instance for health routes
export const healthRoutes = new OpenAPIHono()
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Health'],
      summary: 'Get detailed health status',
      description: 'Returns detailed health status of all system components',
      responses: {
        200: {
          description: 'System is healthy or degraded',
          content: {
            'application/json': {
              schema: healthResponseSchema,
            },
          },
        },
        503: {
          description: 'System is unhealthy',
          content: {
            'application/json': {
              schema: healthResponseSchema,
            },
          },
        },
      },
    }),
    getHealth
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/livez',
      tags: ['Health'],
      summary: 'Kubernetes liveness probe',
      description: 'Checks if the application is running',
      responses: {
        200: {
          description: 'Application is running',
          content: {
            'application/json': {
              schema: simpleHealthResponseSchema,
            },
          },
        },
      },
    }),
    getLiveness
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/readyz',
      tags: ['Health'],
      summary: 'Kubernetes readiness probe',
      description: 'Checks if the application is ready to receive traffic',
      responses: {
        200: {
          description: 'Application is ready',
          content: {
            'application/json': {
              schema: simpleHealthResponseSchema,
            },
          },
        },
        503: {
          description: 'Application is not ready',
          content: {
            'application/json': {
              schema: simpleHealthResponseSchema,
            },
          },
        },
      },
    }),
    getReadiness
  ); 