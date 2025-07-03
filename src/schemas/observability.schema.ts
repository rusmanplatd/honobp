import { z } from 'zod';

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