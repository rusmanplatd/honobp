import type { Context, MiddlewareHandler } from 'hono';
import { trace, context, SpanStatusCode, SpanKind } from '@opentelemetry/api';
import { env } from '../config/env';
import { logger } from '../utils/observability';
import { getTenant } from '../utils/tenantUtils';

const tracer = trace.getTracer('honobp-api');

/**
 * Middleware for distributed tracing
 */
export const tracingMiddleware: MiddlewareHandler = async (c, next) => {
  if (!env.TRACING_ENABLED) {
    return next();
  }

  const url = new URL(c.req.url);
  const method = c.req.method;
  const path = url.pathname;

  // Create a span for the request
  const span = tracer.startSpan(`${method} ${path}`, {
    kind: SpanKind.SERVER,
    attributes: {
      'http.method': method,
      'http.url': url.toString(),
      'http.path': path,
      'http.host': url.host,
      'http.scheme': url.protocol.replace(':', ''),
      'http.request_id': c.get('requestId') || 'unknown',
      'http.user_agent': c.req.header('user-agent') || 'unknown',
    },
  });

  // Add tenant information if available
  try {
    const tenant = getTenant(c);
    if (tenant) {
      span.setAttribute('tenant.id', tenant.id);
      span.setAttribute('tenant.name', tenant.name);
      span.setAttribute('tenant.domain', tenant.domain);
    }
  } catch (error) {
    // Ignore tenant errors in tracing
  }

  // Add user information if available
  const user = c.get('user');
  if (user) {
    span.setAttribute('user.id', user.id);
    span.setAttribute('user.email', user.email);
  }

  // Use the current span as the parent for any new spans
  return context.with(trace.setSpan(context.active(), span), async () => {
    try {
      const startTime = performance.now();
      await next();
      const endTime = performance.now();
      
      // Record response information
      span.setAttribute('http.status_code', c.res.status);
      span.setAttribute('http.response_time_ms', endTime - startTime);
      
      if (c.res.status >= 400) {
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: `Error response: ${c.res.status}`,
        });
      } else {
        span.setStatus({ code: SpanStatusCode.OK });
      }
    } catch (error) {
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: error instanceof Error ? error.message : 'Unknown error',
      });
      span.recordException(error instanceof Error ? error : new Error('Unknown error'));
      throw error;
    } finally {
      span.end();
    }
  });
}; 