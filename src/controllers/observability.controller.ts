import type { Context } from "hono";
import { logger } from "../utils/observability";
import {
  blockIp,
  getRateLimitStatus,
  isRateLimited,
  resetRateLimit,
  unblockIp,
} from "../utils/rateLimiter";
import { env } from "../config/env";
import { webSocketManager } from "../utils/websocket";
import { jobScheduler } from "../jobs/scheduler";
import { metrics } from "../utils/observability";
import { register } from "prom-client";
import { cacheDashboard } from "../utils/cache-dashboard";
import { z } from "zod";
import {
  healthResponseSchema,
  observabilityStatusSchema,
  tracingConfigSchema,
  webSocketStatusSchema,
  jobRequestSchema,
  jobResponseSchema,
  blockIpRequestSchema,
  unblockIpRequestSchema,
  resetRateLimitRequestSchema,
} from "../schemas/observability.schema";
import {
  successResponse,
  errorResponse,
  badRequestResponse,
  notFoundResponse,
  handleControllerError,
} from "../utils/responseUtils";
import { validateRequestAndThrow } from "../utils/validator";

/**
 * Get metrics in Prometheus format
 */
export const getMetrics = async (c: Context) => {
  try {
    const metricsData = await register.metrics();
    c.header("Content-Type", "text/plain; version=0.0.4");
    return c.text(metricsData);
  } catch (error) {
    return handleControllerError(c, error, "metrics");
  }
};

/**
 * Get health status
 */
export const getHealth = async (c: Context) => {
  // Simple health check
  return successResponse(c, {
    status: "ok",
    timestamp: new Date().toISOString(),
  });
};

/**
 * Get cache dashboard
 */
export const getCacheDashboard = async (c: Context) => {
  try {
    const html = cacheDashboard.generateHtmlDashboard();
    return c.html(html);
  } catch (error) {
    return handleControllerError(c, error, "cache dashboard");
  }
};

/**
 * Get observability status
 */
export const getObservabilityStatus = async (c: Context) => {
  return successResponse(c, {
    metrics: {
      enabled: env.METRICS_ENABLED,
      port: 3000,
      endpoint: "/metrics",
      exporter: "prometheus",
      mimir: false,
      mimirEndpoint: null,
    },
    tracing: {
      enabled: env.TRACING_ENABLED,
      exporter: "jaeger",
      endpoint: env.TRACING_ENDPOINT || null,
      serviceName: "honobp",
      serviceVersion: "1.0.0",
      tempo: false,
    },
    health: {
      enabled: true,
      endpoints: {
        health: "/health",
        liveness: "/health",
        readiness: "/health",
      },
    },
    logging: {
      level: env.LOG_LEVEL,
      colors: env.NODE_ENV === "development",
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
  });
};

/**
 * Get tracing configuration
 */
export const getTracingConfig = async (c: Context) => {
  return successResponse(c, {
    enabled: env.TRACING_ENABLED,
    exporter: "jaeger",
    endpoint: env.TRACING_ENDPOINT || null,
  });
};

/**
 * Get WebSocket status
 */
export const getWebSocketStatus = async (c: Context) => {
  try {
    // Get active connections count from WebSocket manager
    const connections = webSocketManager.getConnectedClientsCount();

    // Get registered devices count
    const devices = webSocketManager.getConnectedDevicesCount();

    return successResponse(c, {
      enabled: true,
      connections,
      devices,
    });
  } catch (error) {
    return handleControllerError(c, error, "WebSocket status");
  }
};

/**
 * Run a scheduled job
 */
export const runJob = async (c: Context) => {
  try {
    const { jobName } = await validateRequestAndThrow(c, jobRequestSchema);

    // Check if the job exists in the scheduler
    const jobStatus = jobScheduler.getJobStatus(jobName);

    if (!jobStatus.exists) {
      return notFoundResponse(c, `Job '${jobName}' not found`);
    }

    // Run the job immediately
    const result = await jobScheduler.runJobNow(jobName);

    // Record metric for job execution
    metrics.userActivityTotal.inc({
      activity_type: `job_execution_${jobName}`,
      tenant: "system",
    });

    return successResponse(c, {
      message: `Job ${jobName} triggered successfully`,
      jobName,
      result,
    });
  } catch (error) {
    return handleControllerError(c, error, "job execution");
  }
};

/**
 * Get traces
 */
export const getTraces = async (c: Context) => {
  try {
    // This is just a placeholder, actual trace data would come from your tracing system
    return successResponse(c, {
      message:
        "Trace information would be available through your tracing backend",
    });
  } catch (error) {
    return handleControllerError(c, error, "traces");
  }
};

/**
 * Get rate limit status for an IP
 */
export const getRateLimitStatusHandler = async (c: Context) => {
  try {
    const ip = c.req.param("ip");

    if (!ip) {
      return badRequestResponse(c, "IP address is required");
    }

    const status = await getRateLimitStatus(ip);

    return successResponse(c, status);
  } catch (error) {
    return handleControllerError(c, error, "rate limit status");
  }
};

/**
 * Block an IP address
 */
export const blockIpHandler = async (c: Context) => {
  try {
    const { ip, duration } = await validateRequestAndThrow(
      c,
      blockIpRequestSchema,
    );

    // Duration is in seconds, default to 1 hour
    const blockDuration = duration || 3600;

    await blockIp(ip, blockDuration);

    return successResponse(c, {
      message: `IP ${ip} blocked successfully for ${blockDuration} seconds`,
      ip,
      duration: blockDuration,
    });
  } catch (error) {
    return handleControllerError(c, error, "IP blocking");
  }
};

/**
 * Unblock an IP address
 */
export const unblockIpHandler = async (c: Context) => {
  try {
    const { ip } = await validateRequestAndThrow(c, unblockIpRequestSchema);

    await unblockIp(ip);

    return successResponse(c, {
      message: `IP ${ip} unblocked successfully`,
      ip,
    });
  } catch (error) {
    return handleControllerError(c, error, "IP unblocking");
  }
};

/**
 * Reset rate limit for an IP address
 */
export const resetRateLimitHandler = async (c: Context) => {
  try {
    const { ip } = await validateRequestAndThrow(
      c,
      resetRateLimitRequestSchema,
    );

    await resetRateLimit(ip);

    return successResponse(c, {
      message: `Rate limit for IP ${ip} reset successfully`,
      ip,
    });
  } catch (error) {
    return handleControllerError(c, error, "rate limit reset");
  }
};

// Schema definitions for routes
export const getRateLimitStatusSchema = {
  method: "get",
  path: "/rate-limits/{ip}",
  tags: ["Observability"],
  summary: "Get rate limit status for an IP address",
  request: {
    params: z.object({
      ip: z.string().describe("IP address to check"),
    }),
  },
  responses: {
    200: {
      description: "Rate limit status",
      content: {
        "application/json": {
          schema: z.object({
            success: z.boolean(),
            data: z
              .object({
                limited: z.boolean(),
                blocked: z.boolean().optional(),
                count: z.number().optional(),
                remaining: z.number().optional(),
                reset: z.number().optional(),
                blockExpires: z.number().optional(),
              })
              .nullable(),
          }),
        },
      },
    },
    500: {
      description: "Server error",
      content: {
        "application/json": {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
  },
};

export const blockIpSchema = {
  method: "post",
  path: "/rate-limits/block",
  tags: ["Observability"],
  summary: "Block an IP address",
  request: {
    body: {
      content: {
        "application/json": {
          schema: z.object({
            ip: z.string().describe("IP address to block"),
            duration: z
              .number()
              .optional()
              .describe("Duration in seconds to block the IP"),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: "IP blocked successfully",
      content: {
        "application/json": {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
            ip: z.string(),
            duration: z.number(),
          }),
        },
      },
    },
    400: {
      description: "Invalid input",
      content: {
        "application/json": {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
    500: {
      description: "Server error",
      content: {
        "application/json": {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
  },
};

export const unblockIpSchema = {
  method: "post",
  path: "/rate-limits/unblock",
  tags: ["Observability"],
  summary: "Unblock an IP address",
  request: {
    body: {
      content: {
        "application/json": {
          schema: z.object({
            ip: z.string().describe("IP address to unblock"),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: "IP unblocked successfully",
      content: {
        "application/json": {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
            ip: z.string(),
          }),
        },
      },
    },
    400: {
      description: "Invalid input",
      content: {
        "application/json": {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
    500: {
      description: "Server error",
      content: {
        "application/json": {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
  },
};

export const resetRateLimitSchema = {
  method: "post",
  path: "/rate-limits/reset",
  tags: ["Observability"],
  summary: "Reset rate limit for an IP address",
  request: {
    body: {
      content: {
        "application/json": {
          schema: z.object({
            ip: z.string().describe("IP address to reset rate limit for"),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: "Rate limit reset successfully",
      content: {
        "application/json": {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
            ip: z.string(),
          }),
        },
      },
    },
    400: {
      description: "Invalid input",
      content: {
        "application/json": {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
    500: {
      description: "Server error",
      content: {
        "application/json": {
          schema: z.object({
            success: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
  },
};
