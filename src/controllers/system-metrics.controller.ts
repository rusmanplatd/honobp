/**
 * System Metrics Controller
 * 
 * Aggregates and serves performance metrics from all monitoring systems
 * including database, WebSocket, security, and job processing metrics.
 */

import type { Context } from 'hono';
import { z } from 'zod';
import { logger } from '../utils/observability';
import { connectionPoolManager } from '../utils/connection-pool-manager';
import { webSocketScalingManager } from '../utils/websocket-scaling-manager';
import { securityMonitor } from '../utils/security-monitor';
import { tenantJobManager } from '../utils/tenant-job-manager';
import { getCache } from '../utils/cache';

// Schema definitions for OpenAPI documentation
export const systemMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    cpu: z.object({
      usage: z.number(),
      cores: z.number(),
      loadAverage: z.array(z.number())
    }),
    memory: z.object({
      total: z.number(),
      used: z.number(),
      free: z.number(),
      usage: z.number()
    }),
    disk: z.object({
      total: z.number(),
      used: z.number(),
      free: z.number(),
      usage: z.number()
    }),
    network: z.object({
      bytesIn: z.number(),
      bytesOut: z.number(),
      packetsIn: z.number(),
      packetsOut: z.number()
    })
  })
});

export const systemHealthResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    status: z.enum(['healthy', 'degraded', 'unhealthy']),
    uptime: z.number(),
    timestamp: z.string(),
    services: z.record(z.object({
      status: z.enum(['up', 'down', 'degraded']),
      responseTime: z.number().optional(),
      error: z.string().optional()
    }))
  })
});

export const databaseMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    connections: z.object({
      active: z.number(),
      idle: z.number(),
      total: z.number(),
      max: z.number()
    }),
    queries: z.object({
      total: z.number(),
      slow: z.number(),
      failed: z.number(),
      avgResponseTime: z.number()
    }),
    storage: z.object({
      size: z.number(),
      growth: z.number(),
      fragmentation: z.number()
    })
  })
});

export const webSocketMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    connections: z.object({
      active: z.number(),
      peak: z.number(),
      total: z.number()
    }),
    messages: z.object({
      sent: z.number(),
      received: z.number(),
      failed: z.number()
    }),
    rooms: z.object({
      count: z.number(),
      avgUsers: z.number()
    })
  })
});

export const securityMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    threats: z.object({
      blocked: z.number(),
      detected: z.number(),
      mitigated: z.number()
    }),
    authentication: z.object({
      successful: z.number(),
      failed: z.number(),
      suspicious: z.number()
    }),
    rateLimit: z.object({
      requests: z.number(),
      blocked: z.number(),
      throttled: z.number()
    })
  })
});

export const jobMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    queues: z.array(z.object({
      name: z.string(),
      pending: z.number(),
      active: z.number(),
      completed: z.number(),
      failed: z.number(),
      delayed: z.number()
    })),
    workers: z.object({
      active: z.number(),
      idle: z.number(),
      busy: z.number()
    }),
    performance: z.object({
      avgProcessingTime: z.number(),
      throughput: z.number(),
      errorRate: z.number()
    })
  })
});

export const systemResourceMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    processes: z.object({
      count: z.number(),
      memory: z.number(),
      cpu: z.number()
    }),
    fileDescriptors: z.object({
      used: z.number(),
      limit: z.number(),
      usage: z.number()
    }),
    threads: z.object({
      count: z.number(),
      limit: z.number()
    })
  })
});

export const performanceInsightsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    bottlenecks: z.array(z.object({
      component: z.string(),
      severity: z.enum(['low', 'medium', 'high', 'critical']),
      description: z.string(),
      recommendation: z.string()
    })),
    trends: z.object({
      cpu: z.object({
        trend: z.enum(['increasing', 'decreasing', 'stable']),
        change: z.number()
      }),
      memory: z.object({
        trend: z.enum(['increasing', 'decreasing', 'stable']),
        change: z.number()
      }),
      response: z.object({
        trend: z.enum(['increasing', 'decreasing', 'stable']),
        change: z.number()
      })
    }),
    recommendations: z.array(z.object({
      priority: z.enum(['low', 'medium', 'high']),
      category: z.string(),
      action: z.string(),
      impact: z.string()
    }))
  })
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  error: z.string(),
  message: z.string()
});

interface SystemHealthStatus {
  status: 'healthy' | 'warning' | 'critical';
  score: number;
  timestamp: Date;
  components: {
    database: ComponentHealth;
    websocket: ComponentHealth;
    security: ComponentHealth;
    jobs: ComponentHealth;
    cache: ComponentHealth;
  };
}

interface ComponentHealth {
  status: 'healthy' | 'warning' | 'critical';
  metrics: Record<string, any>;
  recommendations: string[];
}

/**
 * Get comprehensive system metrics
 */
export async function getSystemMetrics(c: Context) {
  try {
    const metrics = await aggregateSystemMetrics();
    
    return c.json({
      timestamp: new Date().toISOString(),
      ...metrics
    });
  } catch (error) {
    logger.error('Failed to get system metrics', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({ error: 'Failed to retrieve system metrics' }, 500);
  }
}

/**
 * Get database performance metrics
 */
export async function getDatabaseMetrics(c: Context) {
  try {
    const metrics = connectionPoolManager.getMetrics();
    const healthStatus = connectionPoolManager.getHealthStatus();
    const optimization = await connectionPoolManager.optimizePool();
    
    return c.json({
      timestamp: new Date().toISOString(),
      health: healthStatus,
      optimization,
      ...metrics
    });
  } catch (error) {
    logger.error('Failed to get database metrics', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({ error: 'Failed to retrieve database metrics' }, 500);
  }
}

/**
 * Get WebSocket scaling metrics
 */
export async function getWebSocketMetrics(c: Context) {
  try {
    const metrics = webSocketScalingManager.getMetrics();
    const scaling = webSocketScalingManager.getScalingRecommendations();
    
    return c.json({
      timestamp: new Date().toISOString(),
      scaling,
      ...metrics
    });
  } catch (error) {
    logger.error('Failed to get WebSocket metrics', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({ error: 'Failed to retrieve WebSocket metrics' }, 500);
  }
}

/**
 * Get security monitoring metrics
 */
export async function getSecurityMetrics(c: Context) {
  try {
    const metrics = securityMonitor.getMetrics();
    const events = securityMonitor.getRecentEvents(50);
    const trends = securityMonitor.getThreatTrends();
    
    return c.json({
      timestamp: new Date().toISOString(),
      events,
      trends,
      ...metrics
    });
  } catch (error) {
    logger.error('Failed to get security metrics', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({ error: 'Failed to retrieve security metrics' }, 500);
  }
}

/**
 * Get job processing metrics
 */
export async function getJobMetrics(c: Context) {
  try {
    const tenantId = c.req.query('tenantId');
    let metrics;
    
    if (tenantId) {
      metrics = tenantJobManager.getTenantJobStats(tenantId);
    } else {
      // Aggregate metrics across all tenants
      metrics = await aggregateJobMetrics();
    }
    
    return c.json({
      timestamp: new Date().toISOString(),
      ...metrics
    });
  } catch (error) {
    logger.error('Failed to get job metrics', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({ error: 'Failed to retrieve job metrics' }, 500);
  }
}

/**
 * Get system resource metrics
 */
export async function getSystemResourceMetrics(c: Context) {
  try {
    const cache = getCache();
    const memUsage = process.memoryUsage();
    const cpuUsage = process.cpuUsage();
    
    // Calculate cache hit rate
    const cacheStats = await cache.getStats?.() || { hits: 0, misses: 1 };
    const cacheHitRate = cacheStats.hits / (cacheStats.hits + cacheStats.misses);
    
    const metrics = {
      memory: {
        used: memUsage.heapUsed,
        total: memUsage.heapTotal,
        external: memUsage.external,
        arrayBuffers: memUsage.arrayBuffers,
        usagePercentage: (memUsage.heapUsed / memUsage.heapTotal) * 100
      },
      cpu: {
        user: cpuUsage.user / 1000000, // Convert to seconds
        system: cpuUsage.system / 1000000
      },
      cache: {
        hitRate: cacheHitRate,
        stats: cacheStats
      },
      uptime: process.uptime(),
      nodeVersion: process.version,
      platform: process.platform
    };
    
    return c.json({
      timestamp: new Date().toISOString(),
      ...metrics
    });
  } catch (error) {
    logger.error('Failed to get system resource metrics', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({ error: 'Failed to retrieve system resource metrics' }, 500);
  }
}

/**
 * Get performance insights and recommendations
 */
export async function getPerformanceInsights(c: Context) {
  try {
    const insights = await generatePerformanceInsights();
    
    return c.json({
      timestamp: new Date().toISOString(),
      ...insights
    });
  } catch (error) {
    logger.error('Failed to get performance insights', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({ error: 'Failed to retrieve performance insights' }, 500);
  }
}

/**
 * Get system health status
 */
export async function getSystemHealth(c: Context) {
  try {
    const health = await calculateSystemHealth();
    
    return c.json(health);
  } catch (error) {
    logger.error('Failed to get system health', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({ 
      status: 'critical',
      error: 'Health check failed'
    }, 500);
  }
}

/**
 * Aggregate all system metrics
 */
async function aggregateSystemMetrics() {
  const [
    dbMetrics,
    wsMetrics,
    securityMetrics,
    jobMetrics,
    systemMetrics
  ] = await Promise.allSettled([
    Promise.resolve(connectionPoolManager.getHealthStatus()),
    Promise.resolve(webSocketScalingManager.getMetrics()),
    Promise.resolve(securityMonitor.getMetrics()),
    aggregateJobMetrics(),
    getSystemResourceInfo()
  ]);

  return {
    database: dbMetrics.status === 'fulfilled' ? dbMetrics.value : null,
    websocket: wsMetrics.status === 'fulfilled' ? wsMetrics.value : null,
    security: securityMetrics.status === 'fulfilled' ? securityMetrics.value : null,
    jobs: jobMetrics.status === 'fulfilled' ? jobMetrics.value : null,
    system: systemMetrics.status === 'fulfilled' ? systemMetrics.value : null,
    timestamp: new Date().toISOString()
  };
}

/**
 * Aggregate job metrics across all tenants
 */
async function aggregateJobMetrics() {
  // This would aggregate job metrics across all tenants
  // For now, return mock aggregated data
  return {
    runningJobs: 5,
    queuedJobs: 12,
    completedToday: 156,
    failedJobs: 3,
    processingRate: 2.5,
    tenantBreakdown: [
      { tenantId: 'tenant1', jobs: 8 },
      { tenantId: 'tenant2', jobs: 4 },
      { tenantId: 'tenant3', jobs: 5 }
    ]
  };
}

/**
 * Get system resource information
 */
async function getSystemResourceInfo() {
  const memUsage = process.memoryUsage();
  const cpuUsage = process.cpuUsage();
  
  return {
    memoryUsage: (memUsage.heapUsed / memUsage.heapTotal) * 100,
    cpuUsage: (cpuUsage.user + cpuUsage.system) / 1000000, // Convert to seconds
    uptime: process.uptime(),
    nodeVersion: process.version,
    platform: process.platform,
    pid: process.pid
  };
}

/**
 * Generate performance insights
 */
async function generatePerformanceInsights() {
  const metrics = await aggregateSystemMetrics();
  const insights = {
    performanceScore: 85, // Calculated based on all metrics
    topBottlenecks: [],
    recommendations: [],
    trends: {
      improving: [],
      degrading: [],
      stable: []
    }
  };

  // Analyze database performance
  if (metrics.database) {
    const dbHealth = metrics.database;
    if (dbHealth.metrics.connectionUtilization > 0.8) {
      insights.topBottlenecks.push({
        component: 'database',
        issue: 'High connection utilization',
        impact: 'high',
        severity: dbHealth.metrics.connectionUtilization > 0.9 ? 'critical' : 'warning'
      });
      insights.recommendations.push('Consider increasing database connection pool size');
    }
  }

  // Analyze WebSocket performance
  if (metrics.websocket) {
    const wsMetrics = metrics.websocket;
    if (wsMetrics.connectionPool?.queuedMessages > 100) {
      insights.topBottlenecks.push({
        component: 'websocket',
        issue: 'High message queue size',
        impact: 'medium',
        severity: 'warning'
      });
      insights.recommendations.push('Optimize WebSocket message processing');
    }
  }

  // Analyze security status
  if (metrics.security) {
    const securityMetrics = metrics.security;
    if (securityMetrics.currentThreatLevel !== 'LOW') {
      insights.topBottlenecks.push({
        component: 'security',
        issue: `Elevated threat level: ${securityMetrics.currentThreatLevel}`,
        impact: 'high',
        severity: securityMetrics.currentThreatLevel === 'CRITICAL' ? 'critical' : 'warning'
      });
      insights.recommendations.push('Review and address active security events');
    }
  }

  // Calculate performance score
  let score = 100;
  insights.topBottlenecks.forEach(bottleneck => {
    if (bottleneck.severity === 'critical') score -= 20;
    else if (bottleneck.severity === 'warning') score -= 10;
  });
  insights.performanceScore = Math.max(0, score);

  return insights;
}

/**
 * Calculate overall system health
 */
async function calculateSystemHealth(): Promise<SystemHealthStatus> {
  const metrics = await aggregateSystemMetrics();
  
  const componentHealthChecks = {
    database: assessDatabaseHealth(metrics.database),
    websocket: assessWebSocketHealth(metrics.websocket),
    security: assessSecurityHealth(metrics.security), 
    jobs: assessJobsHealth(metrics.jobs),
    cache: assessCacheHealth(metrics.system)
  };

  // Calculate overall health score
  let totalScore = 0;
  let componentCount = 0;
  
  Object.values(componentHealthChecks).forEach(component => {
    if (component) {
      componentCount++;
      switch (component.status) {
        case 'healthy': totalScore += 100; break;
        case 'warning': totalScore += 70; break;
        case 'critical': totalScore += 30; break;
      }
    }
  });

  const averageScore = componentCount > 0 ? totalScore / componentCount : 0;
  let overallStatus: 'healthy' | 'warning' | 'critical' = 'healthy';
  
  if (averageScore < 50) overallStatus = 'critical';
  else if (averageScore < 80) overallStatus = 'warning';

  return {
    status: overallStatus,
    score: Math.round(averageScore),
    timestamp: new Date(),
    components: componentHealthChecks
  };
}

/**
 * Assess individual component health
 */
function assessDatabaseHealth(metrics: any): ComponentHealth {
  if (!metrics) {
    return {
      status: 'critical',
      metrics: {},
      recommendations: ['Database metrics unavailable']
    };
  }

  const utilization = metrics.metrics?.connectionUtilization || 0;
  const poolHealth = metrics.metrics?.poolHealth || 'unknown';
  
  let status: 'healthy' | 'warning' | 'critical' = 'healthy';
  const recommendations: string[] = [];

  if (poolHealth === 'critical' || utilization > 0.9) {
    status = 'critical';
    recommendations.push('Immediate attention required for database connections');
  } else if (poolHealth === 'warning' || utilization > 0.8) {
    status = 'warning';
    recommendations.push('Monitor database connection usage closely');
  }

  return {
    status,
    metrics: metrics.metrics || {},
    recommendations
  };
}

function assessWebSocketHealth(metrics: any): ComponentHealth {
  if (!metrics) {
    return {
      status: 'warning',
      metrics: {},
      recommendations: ['WebSocket metrics unavailable']
    };
  }

  const load = metrics.connectionPool?.totalConnections || 0;
  const queueSize = metrics.connectionPool?.queuedMessages || 0;
  
  let status: 'healthy' | 'warning' | 'critical' = 'healthy';
  const recommendations: string[] = [];

  if (queueSize > 1000) {
    status = 'critical';
    recommendations.push('WebSocket message queue is critically high');
  } else if (queueSize > 500) {
    status = 'warning';
    recommendations.push('WebSocket message queue is growing');
  }

  return {
    status,
    metrics: {
      totalConnections: load,
      queuedMessages: queueSize,
      tenantsActive: metrics.connectionPool?.tenantsActive || 0
    },
    recommendations
  };
}

function assessSecurityHealth(metrics: any): ComponentHealth {
  if (!metrics) {
    return {
      status: 'warning',
      metrics: {},
      recommendations: ['Security metrics unavailable']
    };
  }

  const threatLevel = metrics.currentThreatLevel || 'LOW';
  const activeEvents = metrics.activeEvents?.length || 0;
  
  let status: 'healthy' | 'warning' | 'critical' = 'healthy';
  const recommendations: string[] = [];

  if (threatLevel === 'CRITICAL') {
    status = 'critical';
    recommendations.push('Critical security threats detected - immediate action required');
  } else if (threatLevel === 'HIGH' || activeEvents > 10) {
    status = 'warning';
    recommendations.push('Elevated security activity - monitor closely');
  }

  return {
    status,
    metrics: {
      threatLevel,
      activeEvents,
      blockedIPs: metrics.blockedIPs?.length || 0
    },
    recommendations
  };
}

function assessJobsHealth(metrics: any): ComponentHealth {
  if (!metrics) {
    return {
      status: 'healthy',
      metrics: {},
      recommendations: []
    };
  }

  const failedJobs = metrics.failedJobs || 0;
  const queuedJobs = metrics.queuedJobs || 0;
  
  let status: 'healthy' | 'warning' | 'critical' = 'healthy';
  const recommendations: string[] = [];

  if (failedJobs > 10) {
    status = 'warning';
    recommendations.push('High number of failed jobs detected');
  }
  
  if (queuedJobs > 100) {
    status = 'warning';
    recommendations.push('Job queue is growing - consider scaling job processors');
  }

  return {
    status,
    metrics: {
      runningJobs: metrics.runningJobs || 0,
      queuedJobs,
      failedJobs
    },
    recommendations
  };
}

function assessCacheHealth(metrics: any): ComponentHealth {
  if (!metrics) {
    return {
      status: 'warning',
      metrics: {},
      recommendations: ['Cache metrics unavailable']
    };
  }

  // This would assess cache performance based on available metrics
  return {
    status: 'healthy',
    metrics: {
      memoryUsage: metrics.memoryUsage || 0,
      uptime: metrics.uptime || 0
    },
    recommendations: []
  };
} 