/**
 * Metrics Utility
 * 
 * Provides functionality for collecting and exposing application metrics
 * Enhanced with Mimir support for the LGTM stack
 */

import { Counter, Gauge, Histogram, register } from 'prom-client';
import { env } from '../../config/env';
import logger from './logger';

// Initialize the metrics registry
const Registry = register;

// Add default metrics (memory usage, CPU usage, etc.)
if (env.METRICS_ENABLED) {
  try {
    const { collectDefaultMetrics } = require('prom-client');
    collectDefaultMetrics({ register: Registry });
    logger.info('Default metrics collection enabled');
  } catch (error) {
    logger.error('Failed to initialize default metrics', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
  }
}

// HTTP request metrics
export const httpRequestsTotal = new Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'path', 'status', 'tenant']
});

// HTTP request duration metrics
export const httpRequestDurationMs = new Histogram({
  name: 'http_request_duration_ms',
  help: 'HTTP request duration in milliseconds',
  labelNames: ['method', 'path', 'status', 'tenant'],
  buckets: [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000]
});

// Active connections gauge
export const activeConnections = new Gauge({
  name: 'active_connections',
  help: 'Number of active connections',
  labelNames: ['tenant']
});

// Redis operation metrics
export const redisOperationDurationMs = new Histogram({
  name: 'redis_operation_duration_ms',
  help: 'Redis operation duration in milliseconds',
  labelNames: ['operation', 'tenant'],
  buckets: [1, 5, 10, 25, 50, 100, 250]
});

// Authentication metrics
export const authenticationTotal = new Counter({
  name: 'authentication_total',
  help: 'Total number of authentication attempts',
  labelNames: ['success', 'method', 'tenant']
});

// Rate limit metrics
export const rateLimitTotal = new Counter({
  name: 'rate_limit_total',
  help: 'Total number of rate limit hits',
  labelNames: ['path', 'tenant']
});

// Error metrics
export const errorTotal = new Counter({
  name: 'error_total',
  help: 'Total number of errors',
  labelNames: ['type', 'path', 'tenant']
});

// MFA metrics
export const mfaTotal = new Counter({
  name: 'mfa_total',
  help: 'Total number of MFA attempts',
  labelNames: ['success', 'method', 'tenant']
});

// WebAuthn metrics
export const webauthnTotal = new Counter({
  name: 'webauthn_total',
  help: 'Total number of WebAuthn operations',
  labelNames: ['operation', 'success', 'tenant']
});

// SSO metrics
export const ssoTotal = new Counter({
  name: 'sso_total',
  help: 'Total number of SSO operations',
  labelNames: ['provider', 'operation', 'success', 'tenant']
});

/**
 * Push metrics to Mimir
 */
async function pushToMimir(): Promise<void> {
  if (env.METRICS_EXPORTER !== 'mimir' || !env.METRICS_ENDPOINT) {
    return;
  }

  try {
    const metrics = await Registry.metrics();
    
    await fetch(env.METRICS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain',
      },
      body: metrics,
    });
    
    logger.debug('Metrics pushed to Mimir');
  } catch (error) {
    logger.error('Failed to push metrics to Mimir', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}

// Set up periodic pushing of metrics if using Mimir
if (env.METRICS_ENABLED && env.METRICS_EXPORTER === 'mimir' && env.METRICS_ENDPOINT) {
  const pushInterval = 15000; // 15 seconds
  setInterval(pushToMimir, pushInterval);
  logger.info('Metrics push to Mimir enabled', { endpoint: env.METRICS_ENDPOINT, interval: pushInterval });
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
  fn: () => Promise<T>
): Promise<T> {
  const endTimer = histogram.startTimer(labels);
  try {
    return await fn();
  } finally {
    endTimer();
  }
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
  getMetrics,
  resetMetrics,
  registerMetric,
  measureExecutionTime,
  pushToMimir
};

export default metrics; 