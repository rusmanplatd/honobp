import type { Context } from 'hono';
import { OpenAPIHono } from '@hono/zod-openapi';
import { z } from 'zod';
import { createRoute } from '@hono/zod-openapi';
import { logger } from '../utils/observability';
import { blockIp, getRateLimitStatus, isRateLimited, resetRateLimit, unblockIp } from '../utils/rateLimiter';
import { env } from '../config/env';
import { webSocketManager } from '../utils/websocket';
import { jobScheduler } from '../jobs/scheduler';
import { metrics } from '../utils/observability';
import { register } from 'prom-client';
import { cacheDashboard } from '../utils/cache-dashboard';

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
  // In a real application, you would get this from your WebSocket manager
  return c.json({
    success: true,
    data: {
      enabled: true,
      connections: 0,
      devices: 0,
    },
  });
};

/**
 * Run a scheduled job
 */
export const runJob = async (c: Context) => {
  const body = await c.req.json();
  const jobName = body.jobName;
  
  if (!jobName) {
    return c.json({
      success: false,
      message: 'Job name is required',
    }, 400);
  }
  
  // In a real application, you would run the job
  return c.json({
    success: true,
    message: `Job ${jobName} triggered successfully`,
    jobName,
  });
};

// Define routes
const router = new OpenAPIHono();

// Get traces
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

// Get rate limit status for an IP
const getRateLimitStatusSchema = createRoute({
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
});

export const getRateLimitStatusHandler = async (c: Context) => {
  try {
    const ip = c.req.param('ip');
    
    if (!ip) {
      return c.json({
        success: false,
        message: 'IP address is required',
      }, 400);
    }
    
    // Check if IP is rate limited
    const isLimited = await isRateLimited(ip);
    
    // Get detailed status
    const status = await getRateLimitStatus(ip);
    
    return c.json({
      success: true,
      data: {
        limited: isLimited,
        blocked: status?.blocked || false,
        count: status?.count,
        remaining: status?.remaining,
        reset: status?.reset,
        blockExpires: status?.blockExpires,
      },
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

// Block an IP address
const blockIpSchema = createRoute({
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
            duration: z.number().optional().describe('Block duration in milliseconds (default: 1 hour)'),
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
          }),
        },
      },
    },
    400: {
      description: 'Invalid request',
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
});

export const blockIpHandler = async (c: Context) => {
  try {
    const { ip, duration } = await c.req.json<{ip: string, duration?: number}>();
    
    if (!ip) {
      return c.json({
        success: false,
        message: 'IP address is required',
      }, 400);
    }
    
    const success = await blockIp(ip, duration);
    
    return c.json({
      success,
      message: success ? `IP ${ip} blocked successfully` : `Failed to block IP ${ip}`,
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

// Unblock an IP address
const unblockIpSchema = createRoute({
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
          }),
        },
      },
    },
    400: {
      description: 'Invalid request',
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
});

export const unblockIpHandler = async (c: Context) => {
  try {
    const { ip } = await c.req.json<{ip: string}>();
    
    if (!ip) {
      return c.json({
        success: false,
        message: 'IP address is required',
      }, 400);
    }
    
    const success = await unblockIp(ip);
    
    return c.json({
      success,
      message: success ? `IP ${ip} unblocked successfully` : `Failed to unblock IP ${ip}`,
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

// Reset rate limit for an IP address
const resetRateLimitSchema = createRoute({
  method: 'post',
  path: '/rate-limits/reset',
  tags: ['Observability'],
  summary: 'Reset rate limit counter for an IP address',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            ip: z.string().describe('IP address to reset'),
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
          }),
        },
      },
    },
    400: {
      description: 'Invalid request',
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
});

export const resetRateLimitHandler = async (c: Context) => {
  try {
    const { ip } = await c.req.json<{ip: string}>();
    
    if (!ip) {
      return c.json({
        success: false,
        message: 'IP address is required',
      }, 400);
    }
    
    const success = await resetRateLimit(ip);
    
    return c.json({
      success,
      message: success ? `Rate limit for IP ${ip} reset successfully` : `Failed to reset rate limit for IP ${ip}`,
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

// Register routes with OpenAPI
router.openapi(getRateLimitStatusSchema, getRateLimitStatusHandler);
router.openapi(blockIpSchema, blockIpHandler);
router.openapi(unblockIpSchema, unblockIpHandler);
router.openapi(resetRateLimitSchema, resetRateLimitHandler);

// Create OpenAPIHono instance for observability routes
router.openapi(
  createRoute({
    method: 'get',
    path: '/observability/status',
    tags: ['Observability'],
    summary: 'Get observability status',
    description: 'Returns the current observability status',
    responses: {
      200: {
        description: 'Observability status retrieved successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.object({
                metrics: z.object({
                  enabled: z.boolean(),
                  port: z.number(),
                  endpoint: z.string(),
                  exporter: z.string(),
                  mimir: z.boolean(),
                  mimirEndpoint: z.string().nullable(),
                }),
                tracing: z.object({
                  enabled: z.boolean(),
                  exporter: z.string(),
                  endpoint: z.string().nullable(),
                  serviceName: z.string(),
                  serviceVersion: z.string(),
                  tempo: z.boolean(),
                }),
                health: z.object({
                  enabled: z.boolean(),
                  endpoints: z.object({
                    health: z.string(),
                    liveness: z.string(),
                    readiness: z.string(),
                  }),
                }),
                logging: z.object({
                  level: z.string(),
                  colors: z.boolean().optional(),
                  loki: z.boolean(),
                  lokiEndpoint: z.string().nullable(),
                }),
                lgtmStack: z.object({
                  enabled: z.boolean(),
                  loki: z.boolean(),
                  grafana: z.boolean(),
                  tempo: z.boolean(),
                  mimir: z.boolean(),
                }),
              }),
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
  }),
  getObservabilityStatus
);

router.openapi(
  createRoute({
    method: 'get',
    path: '/tracing/config',
    tags: ['Observability'],
    summary: 'Get tracing configuration',
    description: 'Returns the current tracing configuration',
    responses: {
      200: {
        description: 'Tracing configuration retrieved successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.object({
                enabled: z.boolean(),
                exporter: z.string(),
                endpoint: z.string().nullable(),
              }),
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
              error: z.object({
                type: z.string(),
                message: z.string(),
                details: z.any().optional(),
              }),
            }),
          },
        },
      },
    },
  }),
  getTracingConfig
);

router.openapi(getRateLimitStatusSchema, getRateLimitStatusHandler);
router.openapi(blockIpSchema, blockIpHandler);
router.openapi(unblockIpSchema, unblockIpHandler);
router.openapi(resetRateLimitSchema, resetRateLimitHandler);

router.openapi(
  createRoute({
    method: 'get',
    path: '/websocket/status',
    tags: ['Observability'],
    summary: 'Get WebSocket status',
    description: 'Returns the current WebSocket status',
    responses: {
      200: {
        description: 'WebSocket status retrieved successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              data: z.object({
                enabled: z.boolean(),
                connections: z.number(),
                devices: z.number(),
              }),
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
  }),
  getWebSocketStatus
);

router.openapi(
  createRoute({
    method: 'post',
    path: '/jobs/run',
    tags: ['Observability'],
    summary: 'Run a scheduled job',
    description: 'Manually trigger a scheduled job',
    request: {
      body: {
        content: {
          'application/json': {
            schema: z.object({
              jobName: z.string().describe('Name of the job to run'),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Job triggered successfully',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              message: z.string(),
              jobName: z.string(),
            }),
          },
        },
      },
      400: {
        description: 'Invalid job name',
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
  }),
  runJob
);

router.openapi(
  createRoute({
    method: 'get',
    path: '/health',
    tags: ['Observability'],
    summary: 'Get health status',
    description: 'Returns the current health status',
    responses: {
      200: {
        description: 'Health status retrieved successfully',
        content: {
          'application/json': {
            schema: z.object({
              status: z.string(),
              timestamp: z.string(),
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
  }),
  getHealth
);

router.openapi(
  createRoute({
    method: 'get',
    path: '/cache-dashboard',
    tags: ['Observability'],
    summary: 'Get cache dashboard',
    description: 'Returns the current cache dashboard',
    responses: {
      200: {
        description: 'Cache dashboard retrieved successfully',
        content: {
          'text/html': {
            schema: z.string(),
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'text/html': {
            schema: z.string(),
          },
        },
      },
    },
  }),
  getCacheDashboard
);

export default router; 