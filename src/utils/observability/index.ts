/**
 * Observability Module
 *
 * Exports all observability-related utilities (logging, metrics, tracing)
 * With correlation between logs, metrics, and traces
 */

import logger, { LogLevel, withRequestId } from "./logger";
import metrics from "./metrics";
import tracing from "./tracing";

/**
 * Creates a correlated context for unified observability
 * This helps connect logs, metrics, and traces for the same request
 */
function createCorrelatedContext(
  requestId?: string,
  tenantId?: string | number,
) {
  const traceId = tracing.getTraceId();
  const context = {
    ...(requestId ? { requestId } : {}),
    ...(traceId ? { traceId } : {}),
    ...(tenantId ? { tenantId: String(tenantId) } : {}),
  };

  return {
    logger: logger.withContext(context),
    metrics: {
      ...metrics,
      withLabels: (additionalLabels: Record<string, string>) => ({
        increment: (counter: any, value = 1) => {
          counter.inc(
            {
              ...additionalLabels,
              ...(traceId ? { traceId } : {}),
              ...(tenantId ? { tenant: String(tenantId) } : {}),
            },
            value,
          );
        },
        observe: (histogram: any, value: number) => {
          histogram.observe(
            {
              ...additionalLabels,
              ...(traceId ? { traceId } : {}),
              ...(tenantId ? { tenant: String(tenantId) } : {}),
            },
            value,
          );
        },
        set: (gauge: any, value: number) => {
          gauge.set(
            {
              ...additionalLabels,
              ...(traceId ? { traceId } : {}),
              ...(tenantId ? { tenant: String(tenantId) } : {}),
            },
            value,
          );
        },
      }),
    },
    tracing: {
      ...tracing,
      createSpan: (name: string, options = {}) => {
        const span = tracing.createSpan(name, options);
        if (span) {
          if (requestId) span.setAttribute("requestId", requestId);
          if (tenantId) span.setAttribute("tenantId", String(tenantId));
        }
        return span;
      },
    },
    context,
  };
}

// Export all observability utilities
export {
  // Logger
  logger,
  LogLevel,
  withRequestId,

  // Metrics
  metrics,

  // Tracing
  tracing,

  // Correlation
  createCorrelatedContext,
};

// Default export for convenience
export default {
  logger,
  metrics,
  tracing,
  createCorrelatedContext,
};
