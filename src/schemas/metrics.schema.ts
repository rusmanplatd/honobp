import { z } from "zod";

// OpenAPI schemas for metrics endpoints
export const metricsTextResponseSchema = z
  .string()
  .describe("Prometheus-formatted metrics");
export const metricsErrorResponseSchema = z.string().describe("Error message");

// Prometheus metrics response schema
export const prometheusMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.string().describe("Prometheus-formatted metrics text"),
  contentType: z.string().default("text/plain; version=0.0.4; charset=utf-8"),
});

// Cache metrics response schema
export const cacheMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.record(z.any()),
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});
