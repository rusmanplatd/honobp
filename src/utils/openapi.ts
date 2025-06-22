import { z } from 'zod';
import { createRoute, OpenAPIHono } from '@hono/zod-openapi';

// Error schema
export const ErrorSchema = z.object({
  success: z.boolean().default(false),
  error: z.object({
    type: z.string(),
    message: z.string(),
    code: z.string().optional(),
    details: z.record(z.any()).optional(),
    path: z.string().optional(),
  }),
  requestId: z.string().optional(),
});

// Health response schema
export const HealthComponentSchema = z.object({
  status: z.enum(['UP', 'DOWN', 'DEGRADED']),
  details: z.record(z.any()).optional(),
});

export const HealthResponseSchema = z.object({
  status: z.enum(['UP', 'DOWN', 'DEGRADED']),
  timestamp: z.string().datetime(),
  version: z.string().optional(),
  environment: z.string().optional(),
  components: z.record(HealthComponentSchema).optional(),
});

// Tracing config schema
export const TracingConfigSchema = z.object({
  enabled: z.boolean(),
  exporter: z.enum(['console', 'jaeger', 'zipkin', 'otlp']),
  endpoint: z.string().nullable(),
});

// Observability status schema
export const ObservabilityStatusSchema = z.object({
  metrics: z.object({
    enabled: z.boolean(),
    port: z.string(),
    endpoint: z.string(),
  }),
  tracing: z.object({
    enabled: z.boolean(),
    exporter: z.enum(['console', 'jaeger', 'zipkin', 'otlp']),
    endpoint: z.string().nullable(),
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
  }),
});

// Create OpenAPI routes with zod validation
export function createOpenAPIRoute(
  method: 'get' | 'post' | 'put' | 'delete' | 'patch',
  path: string,
  {
    tags,
    summary,
    description,
    request,
    responses,
    security,
  }: {
    tags: string[];
    summary: string;
    description?: string;
    request?: {
      query?: z.AnyZodObject;
      params?: z.AnyZodObject;
      body?: {
        content: {
          'application/json': {
            schema: z.ZodType;
          };
        };
      };
    };
    responses: {
      [statusCode: string]: {
        description: string;
        content?: {
          [contentType: string]: {
            schema: z.ZodType;
          };
        };
      };
    };
    security?: { [key: string]: string[] }[];
  }
) {
  return createRoute({
    method,
    path,
    tags,
    summary,
    description,
    request: request || {},
    responses,
    security,
  });
}

// Create OpenAPI app
export function createOpenAPIApp() {
  return new OpenAPIHono();
} 