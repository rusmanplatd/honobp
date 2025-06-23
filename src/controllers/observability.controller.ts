import type { Context } from 'hono';
import { z } from 'zod';
import { logger } from '../utils/observability';
import { blockIp, getRateLimitStatus, isRateLimited, resetRateLimit, unblockIp } from '../utils/rateLimiter';
import { env } from '../config/env';
import { webSocketManager } from '../utils/websocket';
import { jobScheduler } from '../jobs/scheduler';
import { metrics } from '../utils/observability';
import { register } from 'prom-client';
import { cacheDashboard } from '../utils/cache-dashboard';

// Schema definitions
export const healthResponseSchema = z.object({
  status: z.string(),
  timestamp: z.string()
});

export const observabilityStatusSchema = z.object({
  success: z.boolean(),
  data: z.object({
    metrics: z.object({
      enabled: z.boolean(),
      port: z.number(),
      endpoint: z.string(),
      exporter: z.string(),
      mimir: z.boolean(),
      mimirEndpoint: z.string().nullable()
    }),
    tracing: z.object({
      enabled: z.boolean(),
      exporter: z.string(),
      endpoint: z.string().nullable(),
      serviceName: z.string(),
      serviceVersion: z.string(),
      tempo: z.boolean()
    }),
    health: z.object({
      enabled: z.boolean(),
      endpoints: z.object({
        health: z.string(),
        liveness: z.string(),
        readiness: z.string()
      })
    }),
    logging: z.object({
      level: z.string(),
      colors: z.boolean(),
      loki: z.boolean(),
      lokiEndpoint: z.string().nullable()
    }),
    lgtmStack: z.object({
      enabled: z.boolean(),
      loki: z.boolean(),
      grafana: z.boolean(),
      tempo: z.boolean(),
      mimir: z.boolean()
    })
  })
});

export const tracingConfigSchema = z.object({
  success: z.boolean(),
  data: z.object({
    enabled: z.boolean(),
    exporter: z.string(),
    endpoint: z.string().nullable()
  })
});

export const webSocketStatusSchema = z.object({
  success: z.boolean(),
  data: z.object({
    enabled: z.boolean(),
    connections: z.number(),
    devices: z.number()
  })
});

export const jobRequestSchema = z.object({
  jobName: z.string()
});

export const jobResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  jobName: z.string().optional()
});

/**
 * Get metrics in Prometheus format
 */
export const getMetrics = async (c: Context) => {
  try {
    const metrics = await register.metrics();
    return c.text(metrics);
  } catch (error) {
    logger.error('Error getting metrics', { error });
    return c.text('Error getting metrics', 500);
  }
};

/**
 * Get health status
 */
export const getHealth = async (c: Context) => {
  // Simple health check
  return c.json({ status: 'ok', timestamp: new Date().toISOString() });
};

/**
 * Get cache dashboard
 */
export const getCacheDashboard = async (c: Context) => {
  try {
    const html = cacheDashboard.generateHtmlDashboard();
    return c.html(html);
  } catch (error) {
    logger.error('Error generating cache dashboard', { error });
    return c.html(`<h1>Error generating cache dashboard</h1><p>${error instanceof Error ? error.message : 'Unknown error'}</p>`, 500);
  }
};

/**
 * Get observability status
 */
export const getObservabilityStatus = async (c: Context) => {
  return c.json({
    success: true,
    data: {
      metrics: {
        enabled: env.METRICS_ENABLED,
        port: 3000,
        endpoint: '/metrics',
        exporter: 'prometheus',
        mimir: false,
        mimirEndpoint: null,
      },
      tracing: {
        enabled: env.TRACING_ENABLED,
        exporter: 'jaeger',
        endpoint: env.TRACING_ENDPOINT || null,
        serviceName: 'honobp',
        serviceVersion: '1.0.0',
        tempo: false,
      },
      health: {
        enabled: true,
        endpoints: {
          health: '/health',
          liveness: '/health',
          readiness: '/health',
        },
      },
      logging: {
        level: env.LOG_LEVEL,
        colors: env.NODE_ENV === 'development',
        loki: false,
        lokiEndpoint: null,
      },
      lgtmStack: {
        enabled: false,
        loki: false,
        grafana: false,
        tempo: false,
        mimir: false,
      },
    },
  });
};

/**
 * Get tracing configuration
 */
export const getTracingConfig = async (c: Context) => {
  return c.json({
    success: true,
    data: {
      enabled: env.TRACING_ENABLED,
      exporter: 'jaeger',
      endpoint: env.TRACING_ENDPOINT || null,
    },
  });
};

/**
 * Get WebSocket status
 */
export const getWebSocketStatus = async (c: Context) => {
  try {
    // Get active connections count from WebSocket manager
    const connections = webSocketManager.getConnectedClientsCount();
    
    // Get registered devices count
    const devices = webSocketManager.getConnectedDevicesCount();
    
    return c.json({
      success: true,
      data: {
        enabled: true,
        connections,
        devices,
      },
    });
  } catch (error) {
    logger.error('Error getting WebSocket status', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({
      success: false,
      message: 'Error getting WebSocket status',
      data: {
        enabled: true,
        connections: 0,
        devices: 0,
      },
    }, 500);
  }
};

/**
 * Run a scheduled job
 */
export const runJob = async (c: Context) => {
  try {
    const body = await c.req.json();
    const jobName = body.jobName;
    
    if (!jobName) {
      return c.json({
        success: false,
        message: 'Job name is required',
      }, 400);
    }
    
    // Check if the job exists in the scheduler
    const jobStatus = jobScheduler.getJobStatus(jobName);
    
    if (!jobStatus.exists) {
      return c.json({
        success: false,
        message: `Job '${jobName}' not found`,
      }, 404);
    }
    
    // Run the job immediately
    const result = await jobScheduler.runJobNow(jobName);
    
    // Record metric for job execution
    metrics.userActivityTotal.inc({ activity_type: `job_execution_${jobName}`, tenant: 'system' });
    
    return c.json({
      success: true,
      message: `Job ${jobName} triggered successfully`,
      jobName,
      result,
    });
  } catch (error) {
    logger.error('Error running job', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({
      success: false,
      message: 'Error running job',
      error: error instanceof Error ? error.message : 'Unknown error',
    }, 500);
  }
};

/**
 * Get traces
 */
export const getTraces = async (c: Context) => {
  try {
    // This is just a placeholder, actual trace data would come from your tracing system
    return c.json({
      success: true,
      message: 'Trace information would be available through your tracing backend',
    });
  } catch (error) {
    logger.error('Error getting traces', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({
      success: false,
      message: 'Error getting traces',
    }, 500);
  }
};

/**
 * Get rate limit status for an IP
 */
export const getRateLimitStatusHandler = async (c: Context) => {
  try {
    const ip = c.req.param('ip');
    
    if (!ip) {
      return c.json({
        success: false,
        message: 'IP address is required',
      }, 400);
    }
    
    const status = await getRateLimitStatus(ip);
    
    return c.json({
      success: true,
      data: status,
    });
  } catch (error) {
    logger.error('Error getting rate limit status', {
      error: error instanceof Error ? error.message : 'Unknown error',
      ip: c.req.param('ip'),
    });
    
    return c.json({
      success: false,
      message: 'Error getting rate limit status',
    }, 500);
  }
};

/**
 * Block an IP address
 */
export const blockIpHandler = async (c: Context) => {
  try {
    const body = await c.req.json();
    const { ip, duration } = body;
    
    if (!ip) {
      return c.json({
        success: false,
        message: 'IP address is required',
      }, 400);
    }
    
    // Duration is in seconds, default to 1 hour
    const blockDuration = duration || 3600;
    
    await blockIp(ip, blockDuration);
    
    return c.json({
      success: true,
      message: `IP ${ip} blocked successfully for ${blockDuration} seconds`,
      ip,
      duration: blockDuration,
    });
  } catch (error) {
    logger.error('Error blocking IP', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({
      success: false,
      message: 'Error blocking IP',
    }, 500);
  }
};

/**
 * Unblock an IP address
 */
export const unblockIpHandler = async (c: Context) => {
  try {
    const body = await c.req.json();
    const { ip } = body;
    
    if (!ip) {
      return c.json({
        success: false,
        message: 'IP address is required',
      }, 400);
    }
    
    await unblockIp(ip);
    
    return c.json({
      success: true,
      message: `IP ${ip} unblocked successfully`,
      ip,
    });
  } catch (error) {
    logger.error('Error unblocking IP', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({
      success: false,
      message: 'Error unblocking IP',
    }, 500);
  }
};

/**
 * Reset rate limit for an IP address
 */
export const resetRateLimitHandler = async (c: Context) => {
  try {
    const body = await c.req.json();
    const { ip } = body;
    
    if (!ip) {
      return c.json({
        success: false,
        message: 'IP address is required',
      }, 400);
    }
    
    await resetRateLimit(ip);
    
    return c.json({
      success: true,
      message: `Rate limit for IP ${ip} reset successfully`,
      ip,
    });
  } catch (error) {
    logger.error('Error resetting rate limit', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({
      success: false,
      message: 'Error resetting rate limit',
    }, 500);
  }
};

// Schema definitions for routes
export const getRateLimitStatusSchema = {
  method: 'get',
  path: '/rate-limits/{ip}',
  tags: ['Observability'],
  summary: 'Get rate limit status for an IP address',
  request: {
    params: z.object({
      ip: z.string().describe('IP address to check'),
    }),
  },
  responses: {
    200: {
      description: 'Rate limit status',
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            data: z.object({
              limited: z.boolean(),
              blocked: z.boolean().optional(),
              count: z.number().optional(),
              remaining: z.number().optional(),
              reset: z.number().optional(),
              blockExpires: z.number().optional(),
            }).nullable(),
          }),
        },
      },
    },
    500: {
      description: 'Server error',
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
  },
};

export const blockIpSchema = {
  method: 'post',
  path: '/rate-limits/block',
  tags: ['Observability'],
  summary: 'Block an IP address',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            ip: z.string().describe('IP address to block'),
            duration: z.number().optional().describe('Duration in seconds to block the IP'),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: 'IP blocked successfully',
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
            ip: z.string(),
            duration: z.number(),
          }),
        },
      },
    },
    400: {
      description: 'Invalid input',
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
    500: {
      description: 'Server error',
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
  },
};

export const unblockIpSchema = {
  method: 'post',
  path: '/rate-limits/unblock',
  tags: ['Observability'],
  summary: 'Unblock an IP address',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            ip: z.string().describe('IP address to unblock'),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: 'IP unblocked successfully',
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
            ip: z.string(),
          }),
        },
      },
    },
    400: {
      description: 'Invalid input',
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
    500: {
      description: 'Server error',
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
  },
};

export const resetRateLimitSchema = {
  method: 'post',
  path: '/rate-limits/reset',
  tags: ['Observability'],
  summary: 'Reset rate limit for an IP address',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            ip: z.string().describe('IP address to reset rate limit for'),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Rate limit reset successfully',
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
            ip: z.string(),
          }),
        },
      },
    },
    400: {
      description: 'Invalid input',
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
    500: {
      description: 'Server error',
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
  },
}; 