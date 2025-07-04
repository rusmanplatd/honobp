import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import {
  getMetrics,
  getHealth,
  getCacheDashboard,
  getObservabilityStatus,
  getTracingConfig,
  getWebSocketStatus,
  runJob,
  getTraces,
  getRateLimitStatusHandler,
  blockIpHandler,
  unblockIpHandler,
  resetRateLimitHandler,
  getRateLimitStatusSchema as getRateLimitStatusSchemaObj,
  blockIpSchema as blockIpSchemaObj,
  unblockIpSchema as unblockIpSchemaObj,
  resetRateLimitSchema as resetRateLimitSchemaObj,
} from "../controllers/observability.controller";
import {
  // Import schemas from schema file
  healthResponseSchema,
  metricsResponseSchema,
  observabilityStatusSchema,
  tracingConfigSchema,
  webSocketStatusSchema,
  jobRequestSchema,
  jobResponseSchema,
  rateLimitStatusResponseSchema,
  blockIpRequestSchema,
  unblockIpRequestSchema,
  resetRateLimitRequestSchema,
  rateLimitOperationResponseSchema,
  cacheDashboardResponseSchema,
  ipParamSchema,
  errorResponseSchema,
} from "../schemas/observability.schema";
import { permissionMiddleware } from "../middlewares/permission";
import { z } from "zod";

// Create router
const router = new OpenAPIHono();

// Schema definitions
// All schemas moved to controller

// Apply permission middleware to all routes except metrics and health
router.openapi(
  createRoute({
    method: "get",
    path: "/metrics",
    tags: ["Observability"],
    summary: "Get Prometheus metrics",
    description:
      "Returns Prometheus metrics in text/plain format for monitoring and alerting",
    responses: {
      200: {
        description: "Prometheus metrics retrieved successfully",
        content: {
          "text/plain": {
            schema: metricsResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  getMetrics,
);

router.openapi(
  createRoute({
    method: "get",
    path: "/health",
    tags: ["Observability"],
    summary: "Get health status",
    description: "Returns the health status of the application",
    responses: {
      200: {
        description: "Health status retrieved successfully",
        content: {
          "application/json": {
            schema: healthResponseSchema,
          },
        },
      },
    },
  }),
  getHealth,
);

// Protected routes
router.use("/observability/*", permissionMiddleware("observability:admin"));
router.use("/tracing/*", permissionMiddleware("observability:admin"));
router.use("/jobs/*", permissionMiddleware("observability:admin"));
router.use("/cache-dashboard", permissionMiddleware("observability:admin"));
router.use("/rate-limits/*", permissionMiddleware("observability:admin"));

// Observability routes
router.openapi(
  createRoute({
    method: "get",
    path: "/observability/status",
    tags: ["Observability"],
    summary: "Get observability status",
    description: "Returns the status of all observability components",
    responses: {
      200: {
        description: "Observability status retrieved successfully",
        content: {
          "application/json": {
            schema: observabilityStatusSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  getObservabilityStatus,
);

router.openapi(
  createRoute({
    method: "get",
    path: "/tracing/config",
    tags: ["Observability"],
    summary: "Get tracing configuration",
    description: "Returns the tracing configuration",
    responses: {
      200: {
        description: "Tracing configuration retrieved successfully",
        content: {
          "application/json": {
            schema: tracingConfigSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  getTracingConfig,
);

router.openapi(
  createRoute({
    method: "get",
    path: "/websocket/status",
    tags: ["Observability"],
    summary: "Get WebSocket status",
    description: "Returns the status of WebSocket connections",
    responses: {
      200: {
        description: "WebSocket status retrieved successfully",
        content: {
          "application/json": {
            schema: webSocketStatusSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  getWebSocketStatus,
);

router.openapi(
  createRoute({
    method: "post",
    path: "/jobs/run",
    tags: ["Observability"],
    summary: "Run a scheduled job",
    description: "Triggers a scheduled job to run immediately",
    request: {
      body: {
        content: {
          "application/json": {
            schema: jobRequestSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Job triggered successfully",
        content: {
          "application/json": {
            schema: jobResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid request",
        content: {
          "application/json": {
            schema: jobResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: jobResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  runJob,
);

// Cache dashboard route
router.openapi(
  createRoute({
    method: "get",
    path: "/cache-dashboard",
    tags: ["Observability"],
    summary: "Get cache dashboard",
    description: "Returns cache dashboard data with statistics and recent keys",
    responses: {
      200: {
        description: "Cache dashboard data retrieved successfully",
        content: {
          "application/json": {
            schema: cacheDashboardResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  getCacheDashboard,
);

// Rate limit routes
// Get rate limit status
router.openapi(
  createRoute({
    method: "get",
    path: "/rate-limits/{ip}",
    tags: ["Observability", "Rate Limiting"],
    summary: "Get rate limit status",
    description: "Returns the rate limit status for a specific IP address",
    request: {
      params: ipParamSchema,
    },
    responses: {
      200: {
        description: "Rate limit status retrieved successfully",
        content: {
          "application/json": {
            schema: rateLimitStatusResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid IP address",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  getRateLimitStatusHandler,
);

// Block IP
router.openapi(
  createRoute({
    method: "post",
    path: "/rate-limits/block",
    tags: ["Observability", "Rate Limiting"],
    summary: "Block IP address",
    description: "Blocks an IP address from making requests",
    request: {
      body: {
        content: {
          "application/json": {
            schema: blockIpRequestSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "IP address blocked successfully",
        content: {
          "application/json": {
            schema: rateLimitOperationResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid request",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  blockIpHandler,
);

// Unblock IP
router.openapi(
  createRoute({
    method: "post",
    path: "/rate-limits/unblock",
    tags: ["Observability", "Rate Limiting"],
    summary: "Unblock IP address",
    description: "Unblocks a previously blocked IP address",
    request: {
      body: {
        content: {
          "application/json": {
            schema: unblockIpRequestSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "IP address unblocked successfully",
        content: {
          "application/json": {
            schema: rateLimitOperationResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid request",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  unblockIpHandler,
);

// Reset rate limit
router.openapi(
  createRoute({
    method: "post",
    path: "/rate-limits/reset",
    tags: ["Observability", "Rate Limiting"],
    summary: "Reset rate limit",
    description: "Resets the rate limit counter for a specific IP address",
    request: {
      body: {
        content: {
          "application/json": {
            schema: resetRateLimitRequestSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Rate limit reset successfully",
        content: {
          "application/json": {
            schema: rateLimitOperationResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid request",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  resetRateLimitHandler,
);

export default router;
