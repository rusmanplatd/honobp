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

/**
 * Get tracing configuration
 */
export async function getTracingConfig(c: Context) {
  try {
    const config = {
      enabled: env.TRACING_ENABLED,
      exporter: env.TRACING_EXPORTER,
      endpoint: env.TRACING_ENDPOINT || null,
    };
    
    return c.json({ success: true, data: config });
  } catch (error) {
    logger.error('Failed to get tracing configuration', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({
      success: false,
      error: {
        type: 'SERVER_ERROR',
        message: 'Failed to get tracing configuration',
        details: error instanceof Error ? { message: error.message } : undefined,
      }
    }, 500);
  }
}

/**
 * Get all observability features status
 */
export const getObservabilityStatus = async (c: Context) => {
  try {
    return c.json({
      success: true,
      data: {
        metrics: {
          enabled: env.METRICS_ENABLED,
          port: env.METRICS_PORT,
          endpoint: `/metrics`,
          exporter: env.METRICS_EXPORTER,
          mimir: env.METRICS_EXPORTER === 'mimir',
          mimirEndpoint: env.METRICS_ENDPOINT || null,
        },
        tracing: {
          enabled: env.TRACING_ENABLED,
          exporter: env.TRACING_EXPORTER,
          endpoint: env.TRACING_ENDPOINT || null,
          serviceName: env.TRACING_SERVICE_NAME || 'honobp',
          serviceVersion: env.TRACING_SERVICE_VERSION || '1.0.0',
          tempo: env.TRACING_EXPORTER === 'otlp',
        },
        health: {
          enabled: true,
          endpoints: {
            health: `/health`,
            liveness: `/livez`,
            readiness: `/readyz`,
          },
        },
        logging: {
          level: env.LOG_LEVEL,
          colors: env.LOG_COLORS,
          loki: !!env.LOKI_URL,
          lokiEndpoint: env.LOKI_URL || null,
        },
        lgtmStack: {
          enabled: !!(env.LOKI_URL && 
                      env.TRACING_EXPORTER === 'otlp' && 
                      env.METRICS_EXPORTER === 'mimir'),
          loki: !!env.LOKI_URL,
          grafana: true,
          tempo: env.TRACING_EXPORTER === 'otlp',
          mimir: env.METRICS_EXPORTER === 'mimir',
        }
      },
    });
  } catch (error) {
    logger.error('Error getting observability status', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({
      success: false,
      message: 'Error getting observability status',
    }, 500);
  }
};

// Define routes
const app = new OpenAPIHono();

// Get metrics
export const getMetrics = async (c: Context) => {
  try {
    // Return metrics from Prometheus registry
    const metricsData = await metrics.getMetrics();
    return c.text(metricsData || '# No metrics available');
  } catch (error) {
    logger.error('Error getting metrics', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.text('# Error getting metrics', 500);
  }
};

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

// Get WebSocket status
export const getWebSocketStatus = async (c: Context) => {
  try {
    // Check admin permission
    const hasPermission = c.get('permissions').includes('system:admin');
    
    if (!hasPermission) {
      return c.json({
        success: false,
        message: 'Insufficient permissions',
      }, 403);
    }

    // Get WebSocket status
    const status = {
      connectedClients: webSocketManager.getConnectedClientsCount(),
      connectedUsers: webSocketManager.getConnectedUsersCount(),
      jobs: jobScheduler.getAllJobsStatus(),
    };

    return c.json({
      success: true,
      data: status,
    });
  } catch (error) {
    logger.error('Failed to get WebSocket status', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    return c.json({
      success: false,
      message: 'Failed to get WebSocket status',
    }, 500);
  }
};

// Run a job now
export const runJob = async (c: Context) => {
  try {
    // Check admin permission
    const hasPermission = c.get('permissions').includes('system:admin');
    
    if (!hasPermission) {
      return c.json({
        success: false,
        message: 'Insufficient permissions',
      }, 403);
    }

    const jobName = c.req.param('name');
    
    // Run the job
    const success = await jobScheduler.runJobNow(jobName);

    if (!success) {
      return c.json({
        success: false,
        message: `Failed to run job: ${jobName}`,
      }, 404);
    }

    return c.json({
      success: true,
      message: `Job ${jobName} started successfully`,
    });
  } catch (error) {
    logger.error('Failed to run job', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    return c.json({
      success: false,
      message: 'Failed to run job',
    }, 500);
  }
};

// Register routes with OpenAPI
app.openapi(getRateLimitStatusSchema, getRateLimitStatusHandler);
app.openapi(blockIpSchema, blockIpHandler);
app.openapi(unblockIpSchema, unblockIpHandler);
app.openapi(resetRateLimitSchema, resetRateLimitHandler);

// Create OpenAPIHono instance for observability routes
export const observabilityRoutes = new OpenAPIHono()
  .openapi(
    createRoute({
      method: 'get',
      path: '/status',
      tags: ['Observability'],
      summary: 'Get observability status',
      description: 'Returns the status of all observability features',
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
                    port: z.number().optional(),
                    endpoint: z.string(),
                    exporter: z.string().optional(),
                    mimir: z.boolean().optional(),
                    mimirEndpoint: z.string().nullable(),
                  }),
                  tracing: z.object({
                    enabled: z.boolean(),
                    exporter: z.string().optional(),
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
  )
  .openapi(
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
  )
  .openapi(getRateLimitStatusSchema, getRateLimitStatusHandler)
  .openapi(blockIpSchema, blockIpHandler)
  .openapi(unblockIpSchema, unblockIpHandler)
  .openapi(resetRateLimitSchema, resetRateLimitHandler)
  .openapi(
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
  )
  .openapi(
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

export { app }; 