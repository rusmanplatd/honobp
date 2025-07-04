import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import {
  getPrometheusMetrics,
  getMetrics,
  getCacheMetrics,
} from "../controllers/metrics.controller";
import {
  cacheMetricsResponseSchema,
  errorResponseSchema,
  prometheusMetricsResponseSchema,
} from "../schemas/metrics.schema";
import { z } from "zod";

// Create OpenAPI app
const router = new OpenAPIHono();

// Prometheus metrics endpoint with OpenAPI documentation
router.openapi(
  createRoute({
    method: "get",
    path: "/",
    tags: ["Metrics"],
    summary: "Get Prometheus metrics",
    description: "Returns application metrics in Prometheus format",
    responses: {
      200: {
        description: "Prometheus metrics retrieved successfully",
        content: {
          "text/plain": {
            schema: z.string().describe("Prometheus-formatted metrics"),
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

// Define cache metrics route with proper OpenAPI schema
router.openapi(
  createRoute({
    method: "get",
    path: "/cache",
    tags: ["Metrics"],
    summary: "Get cache metrics",
    description: "Returns metrics about the cache system",
    responses: {
      200: {
        description: "Cache metrics retrieved successfully",
        content: {
          "application/json": {
            schema: cacheMetricsResponseSchema,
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
  getCacheMetrics,
);

export default router;
