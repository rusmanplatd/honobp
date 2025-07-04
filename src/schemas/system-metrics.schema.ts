import { z } from "zod";

// Schema definitions for OpenAPI documentation
export const systemMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    cpu: z.object({
      usage: z.number(),
      cores: z.number(),
      loadAverage: z.array(z.number()),
    }),
    memory: z.object({
      total: z.number(),
      used: z.number(),
      free: z.number(),
      usage: z.number(),
    }),
    disk: z.object({
      total: z.number(),
      used: z.number(),
      free: z.number(),
      usage: z.number(),
    }),
    network: z.object({
      bytesIn: z.number(),
      bytesOut: z.number(),
      packetsIn: z.number(),
      packetsOut: z.number(),
    }),
  }),
});

export const systemHealthResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    status: z.enum(["healthy", "degraded", "unhealthy"]),
    uptime: z.number(),
    timestamp: z.string(),
    services: z.record(
      z.object({
        status: z.enum(["up", "down", "degraded"]),
        responseTime: z.number().optional(),
        error: z.string().optional(),
      }),
    ),
  }),
});

export const databaseMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    connections: z.object({
      active: z.number(),
      idle: z.number(),
      total: z.number(),
      max: z.number(),
    }),
    queries: z.object({
      total: z.number(),
      slow: z.number(),
      failed: z.number(),
      avgResponseTime: z.number(),
    }),
    storage: z.object({
      size: z.number(),
      growth: z.number(),
      fragmentation: z.number(),
    }),
  }),
});

export const webSocketMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    connections: z.object({
      active: z.number(),
      peak: z.number(),
      total: z.number(),
    }),
    messages: z.object({
      sent: z.number(),
      received: z.number(),
      failed: z.number(),
    }),
    rooms: z.object({
      count: z.number(),
      avgUsers: z.number(),
    }),
  }),
});

export const securityMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    threats: z.object({
      blocked: z.number(),
      detected: z.number(),
      mitigated: z.number(),
    }),
    authentication: z.object({
      successful: z.number(),
      failed: z.number(),
      suspicious: z.number(),
    }),
    rateLimit: z.object({
      requests: z.number(),
      blocked: z.number(),
      throttled: z.number(),
    }),
  }),
});

export const jobMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    queues: z.array(
      z.object({
        name: z.string(),
        pending: z.number(),
        active: z.number(),
        completed: z.number(),
        failed: z.number(),
        delayed: z.number(),
      }),
    ),
    workers: z.object({
      active: z.number(),
      idle: z.number(),
      busy: z.number(),
    }),
    performance: z.object({
      avgProcessingTime: z.number(),
      throughput: z.number(),
      errorRate: z.number(),
    }),
  }),
});

export const systemResourceMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    processes: z.object({
      count: z.number(),
      memory: z.number(),
      cpu: z.number(),
    }),
    fileDescriptors: z.object({
      used: z.number(),
      limit: z.number(),
      usage: z.number(),
    }),
    threads: z.object({
      count: z.number(),
      limit: z.number(),
    }),
  }),
});

export const performanceInsightsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    bottlenecks: z.array(
      z.object({
        component: z.string(),
        severity: z.enum(["low", "medium", "high", "critical"]),
        description: z.string(),
        recommendation: z.string(),
      }),
    ),
    trends: z.object({
      cpu: z.object({
        trend: z.enum(["increasing", "decreasing", "stable"]),
        change: z.number(),
      }),
      memory: z.object({
        trend: z.enum(["increasing", "decreasing", "stable"]),
        change: z.number(),
      }),
      response: z.object({
        trend: z.enum(["increasing", "decreasing", "stable"]),
        change: z.number(),
      }),
    }),
    recommendations: z.array(
      z.object({
        priority: z.enum(["low", "medium", "high"]),
        category: z.string(),
        action: z.string(),
        impact: z.string(),
      }),
    ),
  }),
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  error: z.string(),
  message: z.string(),
});
