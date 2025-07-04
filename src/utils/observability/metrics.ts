/**
 * Metrics Utility
 *
 * Provides functionality for collecting and exposing application metrics
 * With Mimir support for the LGTM stack and business metrics
 */

import { Counter, Gauge, Histogram, register } from "prom-client";
import { env } from "../../config/env";
import logger from "./logger";

// Initialize the metrics registry
const Registry = register;

// Add default metrics (memory usage, CPU usage, etc.)
if (env.METRICS_ENABLED) {
  try {
    const { collectDefaultMetrics } = require("prom-client");
    collectDefaultMetrics({ register: Registry });
    logger.info("Default metrics collection enabled");
  } catch (error) {
    logger.error("Failed to initialize default metrics", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
}

// HTTP request metrics
export const httpRequestsTotal = new Counter({
  name: "http_requests_total",
  help: "Total number of HTTP requests",
  labelNames: ["method", "path", "status", "tenant", "traceId"],
});

// HTTP request duration metrics
export const httpRequestDurationMs = new Histogram({
  name: "http_request_duration_ms",
  help: "HTTP request duration in milliseconds",
  labelNames: ["method", "path", "status", "tenant", "traceId"],
  buckets: [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000],
});

// Active connections gauge
export const activeConnections = new Gauge({
  name: "active_connections",
  help: "Number of active connections",
  labelNames: ["tenant", "traceId"],
});

// Redis operation metrics
export const redisOperationDurationMs = new Histogram({
  name: "redis_operation_duration_ms",
  help: "Redis operation duration in milliseconds",
  labelNames: ["operation", "tenant", "traceId"],
  buckets: [1, 5, 10, 25, 50, 100, 250],
});

// Authentication metrics
export const authenticationTotal = new Counter({
  name: "authentication_total",
  help: "Total number of authentication attempts",
  labelNames: ["success", "method", "tenant", "traceId"],
});

// Rate limit metrics
export const rateLimitTotal = new Counter({
  name: "rate_limit_total",
  help: "Total number of rate limit hits",
  labelNames: ["path", "tenant", "traceId"],
});

// Error metrics
export const errorTotal = new Counter({
  name: "error_total",
  help: "Total number of errors",
  labelNames: ["type", "path", "tenant", "traceId"],
});

// MFA metrics
export const mfaTotal = new Counter({
  name: "mfa_total",
  help: "Total number of MFA attempts",
  labelNames: ["success", "method", "tenant", "traceId"],
});

// WebAuthn metrics
export const webauthnTotal = new Counter({
  name: "webauthn_total",
  help: "Total number of WebAuthn operations",
  labelNames: ["operation", "success", "tenant", "traceId"],
});

// SSO metrics
export const ssoTotal = new Counter({
  name: "sso_total",
  help: "Total number of SSO operations",
  labelNames: ["provider", "operation", "success", "tenant", "traceId"],
});

// New business metrics
// User activity metrics
export const userActivityTotal = new Counter({
  name: "user_activity_total",
  help: "Total number of user activities",
  labelNames: ["activity_type", "tenant", "traceId"],
});

// User registration metrics
export const userRegistrationTotal = new Counter({
  name: "user_registration_total",
  help: "Total number of user registrations",
  labelNames: ["source", "tenant", "traceId"],
});

// Active users gauge
export const activeUsersGauge = new Gauge({
  name: "active_users",
  help: "Number of active users",
  labelNames: ["tenant", "traceId"],
});

// Tenant metrics
export const tenantActivityTotal = new Counter({
  name: "tenant_activity_total",
  help: "Total number of tenant activities",
  labelNames: ["activity_type", "tenant", "traceId"],
});

// API endpoint performance
export const apiEndpointDurationMs = new Histogram({
  name: "api_endpoint_duration_ms",
  help: "API endpoint duration in milliseconds",
  labelNames: ["endpoint", "method", "tenant", "traceId"],
  buckets: [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000],
});

// Database operation metrics
export const dbOperationDurationMs = new Histogram({
  name: "db_operation_duration_ms",
  help: "Database operation duration in milliseconds",
  labelNames: ["operation", "table", "tenant", "traceId"],
  buckets: [1, 5, 10, 25, 50, 100, 250, 500, 1000],
});

// Feature usage metrics
export const featureUsageTotal = new Counter({
  name: "feature_usage_total",
  help: "Total number of feature usages",
  labelNames: ["feature", "tenant", "traceId"],
});

// Notification metrics
export const notificationsSentTotal = new Counter({
  name: "notifications_sent_total",
  help: "Total number of notifications sent",
  labelNames: ["type", "channel", "tenant", "traceId"],
});

// WebSocket metrics
export const websocketMessagesTotal = new Counter({
  name: "websocket_messages_total",
  help: "Total number of WebSocket messages",
  labelNames: ["direction", "type", "tenant", "traceId"],
});

/**
 * Push metrics to Mimir
 */
async function pushToMimir(): Promise<void> {
  if (env.METRICS_EXPORTER !== "mimir" || !env.METRICS_ENDPOINT) {
    return;
  }

  try {
    const metrics = await Registry.metrics();

    await fetch(env.METRICS_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain",
      },
      body: metrics,
    });

    logger.debug("Metrics pushed to Mimir");
  } catch (error) {
    logger.error("Failed to push metrics to Mimir", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
}

// Set up periodic pushing of metrics if using Mimir
if (
  env.METRICS_ENABLED &&
  env.METRICS_EXPORTER === "mimir" &&
  env.METRICS_ENDPOINT
) {
  const pushInterval = 15000; // 15 seconds
  setInterval(pushToMimir, pushInterval);
  logger.info("Metrics push to Mimir enabled", {
    endpoint: env.METRICS_ENDPOINT,
    interval: pushInterval,
  });
}

/**
 * Get metrics in Prometheus format
 */
export async function getMetrics(): Promise<string> {
  return await Registry.metrics();
}

/**
 * Reset all metrics (mainly for testing)
 */
export function resetMetrics(): void {
  Registry.resetMetrics();
}

/**
 * Register a custom metric
 */
export function registerMetric(metric: any): void {
  Registry.registerMetric(metric);
}

/**
 * Measure the execution time of a function and record it as a metric
 */
export async function measureExecutionTime<T>(
  histogram: Histogram<string>,
  labels: Record<string, string>,
  fn: () => Promise<T>,
): Promise<T> {
  const endTimer = histogram.startTimer(labels);
  try {
    return await fn();
  } finally {
    endTimer();
  }
}

/**
 * Track feature usage
 */
export function trackFeatureUsage(
  feature: string,
  tenant: string | number,
): void {
  featureUsageTotal.inc({ feature, tenant: String(tenant) });
}

/**
 * Track user activity
 */
export function trackUserActivity(
  activityType: string,
  tenant: string | number,
): void {
  userActivityTotal.inc({
    activity_type: activityType,
    tenant: String(tenant),
  });
}

/**
 * Update active users count
 */
export function updateActiveUsers(
  count: number,
  tenant: string | number,
): void {
  activeUsersGauge.set({ tenant: String(tenant) }, count);
}

// Export all metrics and functions
const metrics = {
  httpRequestsTotal,
  httpRequestDurationMs,
  activeConnections,
  redisOperationDurationMs,
  authenticationTotal,
  rateLimitTotal,
  errorTotal,
  mfaTotal,
  webauthnTotal,
  ssoTotal,
  // New business metrics
  userActivityTotal,
  userRegistrationTotal,
  activeUsersGauge,
  tenantActivityTotal,
  apiEndpointDurationMs,
  dbOperationDurationMs,
  featureUsageTotal,
  notificationsSentTotal,
  websocketMessagesTotal,
  // Functions
  getMetrics,
  resetMetrics,
  registerMetric,
  measureExecutionTime,
  pushToMimir,
  trackFeatureUsage,
  trackUserActivity,
  updateActiveUsers,
};

export default metrics;
