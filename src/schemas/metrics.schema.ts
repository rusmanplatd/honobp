import { z } from 'zod';

// OpenAPI schemas for metrics endpoints
export const metricsTextResponseSchema = z.string().describe('Prometheus-formatted metrics');
export const metricsErrorResponseSchema = z.string().describe('Error message');

// Cache metrics response schema
export const cacheMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.record(z.any()),
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
}); 