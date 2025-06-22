import type { Context } from 'hono';
import { metrics, logger } from '../utils/observability';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';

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

// Create OpenAPIHono instance for metrics routes
