import { Hono } from 'hono';
import { logger } from './src/utils/observability';
import { env } from './src/config/env';
import { securityMiddleware } from './src/middlewares/security';
import { requestIdMiddleware } from './src/middlewares/requestId';
import { getPrometheusMetrics } from './src/controllers/metrics.controller';

// Create a separate app for metrics
const app = new Hono();

// Apply middlewares
app.use('*', requestIdMiddleware);

// Apply security middlewares
for (const middleware of securityMiddleware) {
  app.use('*', middleware);
}

// Add metrics endpoint
app.get('/metrics', getPrometheusMetrics);

// Add a simple health check
app.get('/health', (c) => {
  return c.json({ 
    status: 'UP', 
    timestamp: new Date().toISOString(),
    observability: {
      metrics: {
        enabled: env.METRICS_ENABLED,
        exporter: env.METRICS_EXPORTER,
      },
      tracing: {
        enabled: env.TRACING_ENABLED,
        exporter: env.TRACING_EXPORTER,
      },
      logging: {
        level: env.LOG_LEVEL,
        loki: !!env.LOKI_URL,
      }
    }
  });
});

// Start metrics server on a different port
const port = parseInt(env.METRICS_PORT) || 9091;

// Use Bun's native server instead of Node.js
Bun.serve({
  fetch: app.fetch,
  port,
  development: env.NODE_ENV === 'development',
});

logger.info(`Metrics server started on port ${port}`, {
  metricsEnabled: env.METRICS_ENABLED,
  metricsExporter: env.METRICS_EXPORTER,
  tracingEnabled: env.TRACING_ENABLED,
  tracingExporter: env.TRACING_EXPORTER,
  lokiEnabled: !!env.LOKI_URL,
}); 