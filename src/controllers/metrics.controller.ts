import type { Context } from "hono";
import { metrics, logger } from "../utils/observability";
import { register } from "prom-client";
import { cacheMonitor } from "../utils/cache-monitor";
import {
  cacheMetricsResponseSchema,
  errorResponseSchema,
  metricsTextResponseSchema,
  metricsErrorResponseSchema,
} from "../schemas/metrics.schema";
import { successResponse, handleControllerError } from "../utils/responseUtils";

/**
 * Get metrics in Prometheus format
 */
export const getPrometheusMetrics = async (c: Context) => {
  try {
    const metricsData = await metrics.getMetrics();
    c.header("Content-Type", "text/plain; version=0.0.4");
    return c.text(metricsData);
  } catch (error) {
    return handleControllerError(c, error, "prometheus metrics");
  }
};

/**
 * Get Prometheus metrics
 */
export const getMetrics = async (c: Context) => {
  try {
    const metrics = await register.metrics();
    return c.text(metrics);
  } catch (error) {
    return handleControllerError(c, error, "metrics");
  }
};

/**
 * Get cache metrics
 */
export const getCacheMetrics = async (c: Context) => {
  try {
    const stats = cacheMonitor.getStats();
    return successResponse(c, stats);
  } catch (error) {
    return handleControllerError(c, error, "cache metrics");
  }
};
