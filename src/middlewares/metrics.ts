import type { Context, Next } from 'hono';
import { metrics, logger } from '../utils/observability';

/**
 * Middleware for collecting HTTP request metrics
 */
export const metricsMiddleware = async (c: Context, next: Next) => {
  // Get request details
  const method = c.req.method;
  const path = normalizePath(c.req.path);
  const tenantId = c.get('tenantId')?.toString() || 'unknown';
  
  // Increment active connections
  metrics.activeConnections.inc({ tenant: tenantId });
  
  // Start timer
  const endTimer = metrics.httpRequestDurationMs.startTimer({
    method,
    path,
    tenant: tenantId,
    status: '0' // Will be updated after the response
  });
  
  try {
    // Process the request
    await next();
    
    // Get status code
    const status = c.res.status.toString();
    
    // Record metrics
    metrics.httpRequestsTotal.inc({
      method,
      path,
      status,
      tenant: tenantId
    });
    
    // End timer with final status
    endTimer({ status });
    
  } catch (error) {
    // Record error metrics
    const status = error instanceof Error && 'status' in error 
      ? (error as any).status?.toString() || '500'
      : '500';
    
    metrics.errorTotal.inc({
      type: error instanceof Error ? error.constructor.name : 'Unknown',
      path,
      tenant: tenantId
    });
    
    // End timer with error status
    endTimer({ status });
    
    // Re-throw the error to be handled by error handler
    throw error;
  } finally {
    // Decrement active connections
    metrics.activeConnections.dec({ tenant: tenantId });
  }
};

/**
 * Normalize path to reduce cardinality
 * e.g. /users/123 -> /users/:id
 */
function normalizePath(path: string): string {
  return path
    // Replace numeric IDs
    .replace(/\/\d+(?=\/|$)/g, '/:id')
    // Replace UUIDs
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/g, '/:uuid')
    // Replace hash-like strings
    .replace(/\/[0-9a-f]{24,32}(?=\/|$)/g, '/:hash');
} 