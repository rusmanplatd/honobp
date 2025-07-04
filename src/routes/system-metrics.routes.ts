/**
 * System Metrics Routes
 *
 * API routes for system performance monitoring and metrics
 */

import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { z } from "zod";
import * as systemMetricsController from "../controllers/system-metrics.controller";
import { authMiddleware } from "../middlewares/auth";
import { permissionMiddleware } from "../middlewares/permission";
import {
  // Import schemas from schema file
  systemMetricsResponseSchema,
  systemHealthResponseSchema,
  databaseMetricsResponseSchema,
  webSocketMetricsResponseSchema,
  securityMetricsResponseSchema,
  jobMetricsResponseSchema,
  systemResourceMetricsResponseSchema,
  performanceInsightsResponseSchema,
  errorResponseSchema,
} from "../schemas/system-metrics.schema";

const router = new OpenAPIHono();

// Schema definitions moved to controller

// Apply authentication to all routes
router.use("/*", authMiddleware());

// System overview metrics (requires admin permission)
router.openapi(
  createRoute({
    method: "get",
    path: "/",
    tags: ["System Metrics"],
    summary: "Get system metrics",
    description:
      "Returns comprehensive system performance metrics including CPU, memory, disk, and network usage",
    responses: {
      200: {
        description: "System metrics retrieved successfully",
        content: {
          "application/json": {
            schema: systemMetricsResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  systemMetricsController.getSystemMetrics,
);

// System health status (requires admin permission)
router.openapi(
  createRoute({
    method: "get",
    path: "/health",
    tags: ["System Metrics"],
    summary: "Get system health status",
    description:
      "Returns the overall health status of the system and its components",
    responses: {
      200: {
        description: "System health status retrieved successfully",
        content: {
          "application/json": {
            schema: systemHealthResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  systemMetricsController.getSystemHealth,
);

// Database performance metrics
router.openapi(
  createRoute({
    method: "get",
    path: "/database",
    tags: ["System Metrics"],
    summary: "Get database performance metrics",
    description:
      "Returns database performance metrics including connections, queries, and storage statistics",
    responses: {
      200: {
        description: "Database metrics retrieved successfully",
        content: {
          "application/json": {
            schema: databaseMetricsResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  permissionMiddleware("system.metrics.database"),
  systemMetricsController.getDatabaseMetrics,
);

// WebSocket scaling metrics
router.openapi(
  createRoute({
    method: "get",
    path: "/websocket",
    tags: ["System Metrics"],
    summary: "Get WebSocket scaling metrics",
    description:
      "Returns WebSocket performance metrics including active connections, messages, and room statistics",
    responses: {
      200: {
        description: "WebSocket metrics retrieved successfully",
        content: {
          "application/json": {
            schema: webSocketMetricsResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  permissionMiddleware("system.metrics.websocket"),
  systemMetricsController.getWebSocketMetrics,
);

// Security monitoring metrics
router.openapi(
  createRoute({
    method: "get",
    path: "/security",
    tags: ["System Metrics"],
    summary: "Get security monitoring metrics",
    description:
      "Returns security metrics including threat detection, authentication attempts, and rate limiting statistics",
    responses: {
      200: {
        description: "Security metrics retrieved successfully",
        content: {
          "application/json": {
            schema: securityMetricsResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  permissionMiddleware("system.metrics.security"),
  systemMetricsController.getSecurityMetrics,
);

// Job processing metrics
router.openapi(
  createRoute({
    method: "get",
    path: "/jobs",
    tags: ["System Metrics"],
    summary: "Get job processing metrics",
    description:
      "Returns job queue metrics including pending, active, completed, and failed jobs",
    responses: {
      200: {
        description: "Job metrics retrieved successfully",
        content: {
          "application/json": {
            schema: jobMetricsResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  permissionMiddleware("system.metrics.jobs"),
  systemMetricsController.getJobMetrics,
);

// System resource metrics
router.openapi(
  createRoute({
    method: "get",
    path: "/system",
    tags: ["System Metrics"],
    summary: "Get system resource metrics",
    description:
      "Returns system resource usage metrics including processes, file descriptors, and threads",
    responses: {
      200: {
        description: "System resource metrics retrieved successfully",
        content: {
          "application/json": {
            schema: systemResourceMetricsResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  permissionMiddleware("system.metrics.resources"),
  systemMetricsController.getSystemResourceMetrics,
);

// Performance insights
router.openapi(
  createRoute({
    method: "get",
    path: "/insights",
    tags: ["System Metrics"],
    summary: "Get performance insights",
    description:
      "Returns performance insights including bottlenecks, trends, and recommendations",
    responses: {
      200: {
        description: "Performance insights retrieved successfully",
        content: {
          "application/json": {
            schema: performanceInsightsResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Insufficient permissions",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  permissionMiddleware("system.metrics.insights"),
  systemMetricsController.getPerformanceInsights,
);

export default router;
