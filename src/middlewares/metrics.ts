/**
 * Metrics Middleware
 * 
 * Collects metrics for HTTP requests
 * Enhanced with correlation between logs, metrics, and traces
 */

import type { Context, Next } from 'hono';
import { metrics, tracing } from '../utils/observability';
import { env } from '../config/env';

/**
 * Middleware that collects metrics for HTTP requests
 */
export default async function metricsMiddleware(c: Context, next: Next) {
  // Skip metrics if disabled
  if (!env.METRICS_ENABLED) {
    return await next();
  }

  const startTime = performance.now();
  
  // Get request details
  const method = c.req.method;
  const path = c.req.path;
  const tenantId = c.get('tenantId') || 'unknown';
  const requestId = c.get('requestId') || '';
  const traceId = tracing.getTraceId() || '';
  
  // Get or create correlated observability context
  const observability = c.get('observability') || {
    metrics: {
      withLabels: (labels: Record<string, string>) => metrics
    }
  };
  
  // Increment active connections
  metrics.activeConnections.inc({ tenant: String(tenantId), traceId });
  
  try {
    // Process the request
    await next();
    
    // Record request duration
    const endTime = performance.now();
    const duration = endTime - startTime;
    
    // Get response status
    const status = c.res.status;
    
    // Use correlated metrics if available
    const correlatedMetrics = observability.metrics.withLabels({
      method,
      path,
      status: String(status)
    });
    
    // Record request metrics
    correlatedMetrics.observe(metrics.httpRequestDurationMs, duration);
    correlatedMetrics.increment(metrics.httpRequestsTotal);
    
    // Record API endpoint performance
    if (path.startsWith('/api/')) {
      correlatedMetrics.observe(metrics.apiEndpointDurationMs, duration);
    }
    
    // Record errors
    if (status >= 400) {
      const errorType = status >= 500 ? 'server_error' : 'client_error';
      correlatedMetrics.increment(metrics.errorTotal, {
        type: errorType,
        path
      });
    }
  } catch (error) {
    // Record error metrics
    const correlatedMetrics = observability.metrics.withLabels({
      method,
      path,
      status: '500'
    });
    
    correlatedMetrics.increment(metrics.errorTotal, {
      type: 'exception',
      path
    });
    
    throw error;
  } finally {
    // Decrement active connections
    metrics.activeConnections.dec({ tenant: String(tenantId), traceId });
  }
} 