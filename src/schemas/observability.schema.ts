import { z } from "zod";

// Schema definitions
export const healthResponseSchema = z.object({
  status: z.string(),
  timestamp: z.string(),
});

// Prometheus metrics response schema (text/plain format)
export const metricsResponseSchema = z
  .string()
  .describe("Prometheus metrics in text/plain format");

export const observabilityStatusSchema = z.object({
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
      colors: z.boolean(),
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
});

export const tracingConfigSchema = z.object({
  success: z.boolean(),
  data: z.object({
    enabled: z.boolean(),
    exporter: z.string(),
    endpoint: z.string().nullable(),
  }),
});

export const webSocketStatusSchema = z.object({
  success: z.boolean(),
  data: z.object({
    enabled: z.boolean(),
    connections: z.number(),
    devices: z.number(),
  }),
});

export const jobRequestSchema = z.object({
  jobName: z.string(),
});

export const jobResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  jobName: z.string().optional(),
});

// Rate limit schemas
export const rateLimitStatusResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    ip: z.string(),
    requests: z.number(),
    windowStart: z.number(),
    isBlocked: z.boolean(),
    remaining: z.number(),
    resetTime: z.number(),
  }),
});

export const blockIpRequestSchema = z.object({
  ip: z.string(),
  duration: z.number().optional(),
  reason: z.string().optional(),
});

export const unblockIpRequestSchema = z.object({
  ip: z.string(),
});

export const resetRateLimitRequestSchema = z.object({
  ip: z.string(),
});

export const rateLimitOperationResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z
    .object({
      ip: z.string(),
      action: z.string(),
      timestamp: z.number(),
    })
    .optional(),
});

// Cache dashboard response schema
export const cacheDashboardResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    stats: z.object({
      totalKeys: z.number(),
      memoryUsage: z.number(),
      hitRate: z.number(),
      missRate: z.number(),
      evictions: z.number(),
    }),
    recentKeys: z.array(
      z.object({
        key: z.string(),
        ttl: z.number(),
        size: z.number(),
        lastAccessed: z.number(),
      }),
    ),
    namespaces: z.array(
      z.object({
        name: z.string(),
        keyCount: z.number(),
        memoryUsage: z.number(),
      }),
    ),
  }),
});

// Parameter schemas
export const ipParamSchema = z.object({
  ip: z.string().ip(),
});

// Error response schema
export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  error: z.string().optional(),
});
