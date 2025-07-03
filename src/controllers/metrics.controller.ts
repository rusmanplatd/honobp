import type { Context } from 'hono';
import { metrics, logger } from '../utils/observability';
import { register } from 'prom-client';
import { cacheMonitor } from '../utils/cache-monitor';
import { cacheMetricsResponseSchema, errorResponseSchema } from '../schemas/metrics.schema';
import { z } from 'zod';

// OpenAPI schemas for metrics endpoints
export const metricsTextResponseSchema = z.string().describe('Prometheus-formatted metrics');
export const metricsErrorResponseSchema = z.string().describe('Error message');

/**
 * Get metrics in Prometheus format
 */
export const getPrometheusMetrics = async (c: Context) => {
  try {
    const metricsData = await metrics.getMetrics();
    c.header('Content-Type', 'text/plain; version=0.0.4');
    return c.text(metricsData);
  } catch (error) {
    logger.error('Error getting metrics', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.text('Error getting metrics', 500);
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
    logger.error('Error getting metrics', { error });
    return c.text('Error getting metrics', 500);
  }
};

/**
 * Get cache metrics
 */
export const getCacheMetrics = async (c: Context) => {
  try {
    const stats = cacheMonitor.getStats();
    return c.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Error getting cache metrics', { error });
    return c.json({
      success: false,
      message: 'Error getting cache metrics'
    }, 500);
  }
};
