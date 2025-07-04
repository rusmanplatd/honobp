import { z } from "zod";

// Schema definitions for OpenAPI documentation
export const healthResponseSchema = z.object({
  status: z.enum(["healthy", "degraded", "unhealthy"]),
  timestamp: z.string(),
  version: z.string(),
  uptime: z.number(),
  components: z.record(
    z.object({
      status: z.enum(["healthy", "degraded", "unhealthy"]),
      details: z.record(z.any()).optional(),
      error: z.string().optional(),
    }),
  ),
  environment: z.string(),
});

export const livenessResponseSchema = z.object({
  status: z.enum(["alive", "down"]),
  uptime: z.number(),
  timestamp: z.string(),
});

export const readinessResponseSchema = z.object({
  status: z.enum(["ready", "not-ready"]),
  timestamp: z.string(),
  details: z.record(
    z.object({
      status: z.enum(["ready", "not-ready"]),
      message: z.string().optional(),
    }),
  ),
});
