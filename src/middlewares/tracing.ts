/**
 * Tracing Middleware
 * 
 * Adds distributed tracing to requests using OpenTelemetry
 * Enhanced with correlation between logs, metrics, and traces
 */

import type { Context, Next } from 'hono';
import { createCorrelatedContext, tracing } from '../utils/observability';
import { env } from '../config/env';

/**
 * Middleware that adds tracing to requests
 */
export default async function tracingMiddleware(c: Context, next: Next) {
  // Skip tracing if disabled
  if (!env.TRACING_ENABLED) {
    return await next();
  }

  const requestId = c.get('requestId') || '';
  const tenantId = c.get('tenantId');
  
  // Get request details for span attributes
  const method = c.req.method;
  const path = c.req.path;
  const url = new URL(c.req.url);
  const userAgent = c.req.header('user-agent') || '';
  
  // Create a correlated context for this request
  const correlatedContext = createCorrelatedContext(requestId, tenantId);
  
  // Store the correlated context in the Hono context
  c.set('observability', correlatedContext);
  
  // Create a span for the request
  return await tracing.withSpan(`HTTP ${method} ${path}`, async (span) => {
    if (span) {
      // Add request details to span
      span.setAttribute('http.method', method);
      span.setAttribute('http.url', url.toString());
      span.setAttribute('http.path', path);
      span.setAttribute('http.user_agent', userAgent);
      span.setAttribute('http.request_id', requestId);
      if (tenantId) span.setAttribute('tenant.id', String(tenantId));
    }
    
    try {
      // Process the request
      await next();
      
      // Add response details to span
      if (span) {
        span.setAttribute('http.status_code', c.res.status);
        
        // Mark as error if status code is 4xx or 5xx
        if (c.res.status >= 400) {
          span.setStatus({
            code: 2, // SpanStatusCode.ERROR is 2 in OpenTelemetry
            message: `HTTP ${c.res.status}`,
          });
        }
      }
    } catch (error) {
      // Record error in span
      if (span) {
        span.setStatus({
          code: 2, // SpanStatusCode.ERROR is 2 in OpenTelemetry
          message: error instanceof Error ? error.message : 'Unknown error',
        });
        span.recordException(error);
      }
      
      // Log error with correlated context
      correlatedContext.logger.error('Request failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        path,
        method,
      });
      
      throw error;
    }
  });
} 