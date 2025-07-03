/**
 * System Metrics Routes
 * 
 * API routes for system performance monitoring and metrics
 */

import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import * as systemMetricsController from '../controllers/system-metrics.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';

const router = new OpenAPIHono();

// Schema definitions for OpenAPI documentation
const systemMetricsResponseSchema = z.object({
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

const systemHealthResponseSchema = z.object({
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

const databaseMetricsResponseSchema = z.object({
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

const webSocketMetricsResponseSchema = z.object({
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

const securityMetricsResponseSchema = z.object({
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

const jobMetricsResponseSchema = z.object({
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

const systemResourceMetricsResponseSchema = z.object({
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

const performanceInsightsResponseSchema = z.object({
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

const errorResponseSchema = z.object({
  success: z.boolean(),
  error: z.string(),
  message: z.string()
});

// Apply authentication to all routes
router.use('/*', authMiddleware);

// System overview metrics (requires admin permission)
router.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['System Metrics'],
    summary: 'Get system metrics',
    description: 'Returns comprehensive system performance metrics including CPU, memory, disk, and network usage',
    responses: {
      200: {
        description: 'System metrics retrieved successfully',
        content: {
          'application/json': {
            schema: systemMetricsResponseSchema
          }
        }
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      403: {
        description: 'Forbidden - Insufficient permissions',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  systemMetricsController.getSystemMetrics
);

// System health status (requires admin permission)
router.openapi(
  createRoute({
    method: 'get',
    path: '/health',
    tags: ['System Metrics'],
    summary: 'Get system health status',
    description: 'Returns the overall health status of the system and its components',
    responses: {
      200: {
        description: 'System health status retrieved successfully',
        content: {
          'application/json': {
            schema: systemHealthResponseSchema
          }
        }
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      403: {
        description: 'Forbidden - Insufficient permissions',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  systemMetricsController.getSystemHealth
);

// Database performance metrics
router.openapi(
  createRoute({
    method: 'get',
    path: '/database',
    tags: ['System Metrics'],
    summary: 'Get database performance metrics',
    description: 'Returns database performance metrics including connections, queries, and storage statistics',
    responses: {
      200: {
        description: 'Database metrics retrieved successfully',
        content: {
          'application/json': {
            schema: databaseMetricsResponseSchema
          }
        }
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      403: {
        description: 'Forbidden - Insufficient permissions',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  permissionMiddleware('system.metrics.database'),
  systemMetricsController.getDatabaseMetrics
);

// WebSocket scaling metrics
router.openapi(
  createRoute({
    method: 'get',
    path: '/websocket',
    tags: ['System Metrics'],
    summary: 'Get WebSocket scaling metrics',
    description: 'Returns WebSocket performance metrics including active connections, messages, and room statistics',
    responses: {
      200: {
        description: 'WebSocket metrics retrieved successfully',
        content: {
          'application/json': {
            schema: webSocketMetricsResponseSchema
          }
        }
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      403: {
        description: 'Forbidden - Insufficient permissions',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  permissionMiddleware('system.metrics.websocket'),
  systemMetricsController.getWebSocketMetrics
);

// Security monitoring metrics
router.openapi(
  createRoute({
    method: 'get',
    path: '/security',
    tags: ['System Metrics'],
    summary: 'Get security monitoring metrics',
    description: 'Returns security metrics including threat detection, authentication attempts, and rate limiting statistics',
    responses: {
      200: {
        description: 'Security metrics retrieved successfully',
        content: {
          'application/json': {
            schema: securityMetricsResponseSchema
          }
        }
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      403: {
        description: 'Forbidden - Insufficient permissions',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  permissionMiddleware('system.metrics.security'),
  systemMetricsController.getSecurityMetrics
);

// Job processing metrics
router.openapi(
  createRoute({
    method: 'get',
    path: '/jobs',
    tags: ['System Metrics'],
    summary: 'Get job processing metrics',
    description: 'Returns job queue metrics including pending, active, completed, and failed jobs',
    responses: {
      200: {
        description: 'Job metrics retrieved successfully',
        content: {
          'application/json': {
            schema: jobMetricsResponseSchema
          }
        }
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      403: {
        description: 'Forbidden - Insufficient permissions',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  permissionMiddleware('system.metrics.jobs'),
  systemMetricsController.getJobMetrics
);

// System resource metrics
router.openapi(
  createRoute({
    method: 'get',
    path: '/system',
    tags: ['System Metrics'],
    summary: 'Get system resource metrics',
    description: 'Returns system resource usage metrics including processes, file descriptors, and threads',
    responses: {
      200: {
        description: 'System resource metrics retrieved successfully',
        content: {
          'application/json': {
            schema: systemResourceMetricsResponseSchema
          }
        }
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      403: {
        description: 'Forbidden - Insufficient permissions',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  permissionMiddleware('system.metrics.resources'),
  systemMetricsController.getSystemResourceMetrics
);

// Performance insights
router.openapi(
  createRoute({
    method: 'get',
    path: '/insights',
    tags: ['System Metrics'],
    summary: 'Get performance insights',
    description: 'Returns performance insights including bottlenecks, trends, and recommendations',
    responses: {
      200: {
        description: 'Performance insights retrieved successfully',
        content: {
          'application/json': {
            schema: performanceInsightsResponseSchema
          }
        }
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      403: {
        description: 'Forbidden - Insufficient permissions',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  permissionMiddleware('system.metrics.insights'),
  systemMetricsController.getPerformanceInsights
);

export default router; 