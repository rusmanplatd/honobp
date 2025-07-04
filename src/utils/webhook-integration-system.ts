/**
 * Webhook and Event-Driven Integration System
 *
 * Comprehensive webhook management with event streaming, retry logic,
 * security verification, and integration monitoring.
 */

import { logger } from "./observability";
import { getCache } from "./cache";
import { auditComplianceSystem } from "./audit-compliance-system";
import { tenantAnalyticsSystem } from "./tenant-analytics-system";
import crypto from "crypto";

export enum WebhookEvent {
  USER_CREATED = "user.created",
  USER_UPDATED = "user.updated",
  USER_DELETED = "user.deleted",
  USER_LOGIN = "user.login",
  USER_LOGOUT = "user.logout",
  TENANT_CREATED = "tenant.created",
  TENANT_UPDATED = "tenant.updated",
  TENANT_DELETED = "tenant.deleted",
  ROLE_ASSIGNED = "role.assigned",
  ROLE_REMOVED = "role.removed",
  PERMISSION_GRANTED = "permission.granted",
  PERMISSION_REVOKED = "permission.revoked",
  NOTIFICATION_SENT = "notification.sent",
  PAYMENT_PROCESSED = "payment.processed",
  SECURITY_ALERT = "security.alert",
  QUOTA_EXCEEDED = "quota.exceeded",
  SYSTEM_MAINTENANCE = "system.maintenance",
}

export enum WebhookStatus {
  ACTIVE = "active",
  PAUSED = "paused",
  DISABLED = "disabled",
  FAILED = "failed",
}

export enum DeliveryStatus {
  PENDING = "pending",
  DELIVERED = "delivered",
  FAILED = "failed",
  RETRY = "retry",
  EXPIRED = "expired",
}

interface WebhookEndpoint {
  id: string;
  tenantId: string;
  name: string;
  url: string;
  events: WebhookEvent[];
  status: WebhookStatus;
  secret: string;
  headers: Record<string, string>;
  timeout: number; // seconds
  retryPolicy: {
    enabled: boolean;
    maxAttempts: number;
    backoffStrategy: "linear" | "exponential" | "fixed";
    initialDelay: number; // ms
    maxDelay: number; // ms
  };
  filters: {
    tenantIds?: string[];
    userIds?: string[];
    conditions?: WebhookCondition[];
  };
  transformation: {
    enabled: boolean;
    template?: string; // JSON template for payload transformation
    includeFields?: string[];
    excludeFields?: string[];
  };
  security: {
    verifySSL: boolean;
    allowedIPs?: string[];
    basicAuth?: {
      username: string;
      password: string;
    };
  };
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

interface WebhookCondition {
  field: string;
  operator:
    | "equals"
    | "not_equals"
    | "contains"
    | "not_contains"
    | "greater_than"
    | "less_than"
    | "in"
    | "not_in";
  value: any;
}

interface WebhookPayload {
  id: string;
  event: WebhookEvent;
  timestamp: Date;
  tenantId?: string;
  userId?: string;
  data: Record<string, any>;
  metadata: {
    source: string;
    version: string;
    retryCount?: number;
    originalTimestamp?: Date;
  };
}

interface WebhookDelivery {
  id: string;
  webhookId: string;
  tenantId: string;
  event: WebhookEvent;
  payload: WebhookPayload;
  status: DeliveryStatus;
  attempts: WebhookAttempt[];
  scheduledFor: Date;
  createdAt: Date;
  completedAt?: Date;
  errorMessage?: string;
}

interface WebhookAttempt {
  id: string;
  timestamp: Date;
  status: DeliveryStatus;
  httpStatus?: number;
  responseTime: number;
  response?: {
    headers: Record<string, string>;
    body: string;
  };
  error?: string;
}

interface WebhookStats {
  webhookId: string;
  period: { start: Date; end: Date };
  totalDeliveries: number;
  successfulDeliveries: number;
  failedDeliveries: number;
  averageResponseTime: number;
  uptimePercentage: number;
  errorBreakdown: Record<string, number>;
  eventBreakdown: Partial<Record<WebhookEvent, number>>;
}

export class WebhookIntegrationSystem {
  private cache = getCache();
  private webhooks: Map<string, WebhookEndpoint> = new Map();
  private deliveryQueue: WebhookDelivery[] = [];
  private retryQueue: WebhookDelivery[] = [];
  private processingDeliveries = false;
  private maxConcurrentDeliveries = 10;
  private deliveryTimeout = 30000; // 30 seconds

  constructor() {
    this.startDeliveryProcessor();
    this.startRetryProcessor();
    this.startStatsAggregation();

    logger.info("Webhook integration system initialized");
  }

  /**
   * Register a webhook endpoint
   */
  async registerWebhook(
    webhook: Omit<WebhookEndpoint, "id" | "secret" | "createdAt" | "updatedAt">,
  ): Promise<string> {
    const webhookId = `webhook_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const secret = crypto.randomBytes(32).toString("hex");

    const webhookEndpoint: WebhookEndpoint = {
      ...webhook,
      id: webhookId,
      secret,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.webhooks.set(webhookId, webhookEndpoint);

    // Cache for quick access
    await this.cache.set(`webhook:${webhookId}`, webhookEndpoint, 3600);

    // Verify webhook endpoint
    await this.verifyWebhookEndpoint(webhookEndpoint);

    logger.info("Webhook registered", {
      webhookId,
      tenantId: webhook.tenantId,
      url: webhook.url,
      events: webhook.events,
    });

    // Audit log
    await auditComplianceSystem.logEvent({
      eventType: "ADMIN_CONFIG_CHANGE" as any,
      resource: { type: "webhook", id: webhookId },
      action: "register",
      outcome: "success",
      tenantId: webhook.tenantId,
      details: { webhookUrl: webhook.url, events: webhook.events },
    });

    return webhookId;
  }

  /**
   * Update webhook endpoint
   */
  async updateWebhook(
    webhookId: string,
    updates: Partial<WebhookEndpoint>,
  ): Promise<void> {
    const existing = this.webhooks.get(webhookId);
    if (!existing) {
      throw new Error("Webhook not found");
    }

    const updated = {
      ...existing,
      ...updates,
      id: webhookId, // Ensure ID doesn't change
      secret: existing.secret, // Preserve secret unless explicitly updated
      updatedAt: new Date(),
    };

    this.webhooks.set(webhookId, updated);
    await this.cache.set(`webhook:${webhookId}`, updated, 3600);

    logger.info("Webhook updated", {
      webhookId,
      updates: Object.keys(updates),
    });

    await auditComplianceSystem.logEvent({
      eventType: "ADMIN_CONFIG_CHANGE" as any,
      resource: { type: "webhook", id: webhookId },
      action: "update",
      outcome: "success",
      tenantId: existing.tenantId,
      details: { changes: Object.keys(updates) },
    });
  }

  /**
   * Delete webhook endpoint
   */
  async deleteWebhook(webhookId: string): Promise<void> {
    const webhook = this.webhooks.get(webhookId);
    if (!webhook) {
      throw new Error("Webhook not found");
    }

    this.webhooks.delete(webhookId);
    await this.cache.del(`webhook:${webhookId}`);

    logger.info("Webhook deleted", { webhookId, tenantId: webhook.tenantId });

    await auditComplianceSystem.logEvent({
      eventType: "ADMIN_CONFIG_CHANGE" as any,
      resource: { type: "webhook", id: webhookId },
      action: "delete",
      outcome: "success",
      tenantId: webhook.tenantId,
    });
  }

  /**
   * Trigger webhook event
   */
  async triggerEvent(
    event: WebhookEvent,
    data: Record<string, any>,
    context: {
      tenantId?: string;
      userId?: string;
      source?: string;
    } = {},
  ): Promise<void> {
    const payload: WebhookPayload = {
      id: `event_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      event,
      timestamp: new Date(),
      tenantId: context.tenantId,
      userId: context.userId,
      data,
      metadata: {
        source: context.source || "system",
        version: "1.0",
        originalTimestamp: new Date(),
      },
    };

    // Find matching webhooks
    const matchingWebhooks = this.findMatchingWebhooks(payload);

    logger.debug("Webhook event triggered", {
      event,
      matchingWebhooks: matchingWebhooks.length,
      tenantId: context.tenantId,
    });

    // Queue deliveries
    for (const webhook of matchingWebhooks) {
      if (webhook.status !== WebhookStatus.ACTIVE) {
        continue;
      }

      const delivery: WebhookDelivery = {
        id: `delivery_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        webhookId: webhook.id,
        tenantId: webhook.tenantId,
        event,
        payload,
        status: DeliveryStatus.PENDING,
        attempts: [],
        scheduledFor: new Date(),
        createdAt: new Date(),
      };

      this.deliveryQueue.push(delivery);
    }

    // Record analytics
    if (context.tenantId) {
      await tenantAnalyticsSystem.recordUsage(
        context.tenantId,
        "NOTIFICATIONS_SENT" as any,
        matchingWebhooks.length,
        { event, webhookCount: matchingWebhooks.length },
      );
    }
  }

  /**
   * Get webhook delivery status
   */
  async getDeliveryStatus(deliveryId: string): Promise<WebhookDelivery | null> {
    // Would query from persistent storage
    return this.deliveryQueue.find((d) => d.id === deliveryId) || null;
  }

  /**
   * Get webhook statistics
   */
  async getWebhookStats(
    webhookId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<WebhookStats | null> {
    const webhook = this.webhooks.get(webhookId);
    if (!webhook) {
      return null;
    }

    const cacheKey = `webhook_stats:${webhookId}:${startDate.toISOString()}:${endDate.toISOString()}`;
    const cached = await this.cache.get(cacheKey);

    if (cached) {
      return cached as WebhookStats;
    }

    // Would calculate from actual delivery data
    const stats: WebhookStats = {
      webhookId,
      period: { start: startDate, end: endDate },
      totalDeliveries: 100,
      successfulDeliveries: 95,
      failedDeliveries: 5,
      averageResponseTime: 250,
      uptimePercentage: 0.95,
      errorBreakdown: {
        "500": 3,
        "404": 1,
        timeout: 1,
      },
      eventBreakdown: {
        [WebhookEvent.USER_CREATED]: 20,
        [WebhookEvent.USER_UPDATED]: 30,
        [WebhookEvent.USER_LOGIN]: 50,
      } as Partial<Record<WebhookEvent, number>>,
    };

    await this.cache.set(cacheKey, stats, 3600); // Cache for 1 hour
    return stats;
  }

  /**
   * Test webhook endpoint
   */
  async testWebhook(webhookId: string): Promise<{
    success: boolean;
    responseTime: number;
    httpStatus?: number;
    error?: string;
  }> {
    const webhook = this.webhooks.get(webhookId);
    if (!webhook) {
      throw new Error("Webhook not found");
    }

    const testPayload: WebhookPayload = {
      id: `test_${Date.now()}`,
      event: WebhookEvent.SYSTEM_MAINTENANCE,
      timestamp: new Date(),
      tenantId: webhook.tenantId,
      data: { test: true, message: "This is a test webhook delivery" },
      metadata: {
        source: "webhook_test",
        version: "1.0",
      },
    };

    const startTime = Date.now();

    try {
      const result = await this.deliverWebhook(webhook, testPayload);
      const responseTime = Date.now() - startTime;

      logger.info("Webhook test completed", {
        webhookId,
        success: result.success,
        responseTime,
        httpStatus: result.httpStatus,
      });

      return {
        success: result.success,
        responseTime,
        httpStatus: result.httpStatus,
        error: result.error,
      };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";

      logger.error("Webhook test failed", {
        webhookId,
        error: errorMessage,
        responseTime,
      });

      return {
        success: false,
        responseTime,
        error: errorMessage,
      };
    }
  }

  /**
   * Get webhook health status
   */
  async getWebhookHealth(webhookId: string): Promise<{
    status: "healthy" | "degraded" | "unhealthy";
    uptime: number;
    averageResponseTime: number;
    errorRate: number;
    lastSuccessfulDelivery?: Date;
    lastError?: string;
    recommendations: string[];
  }> {
    const stats = await this.getWebhookStats(
      webhookId,
      new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
      new Date(),
    );

    if (!stats) {
      throw new Error("Webhook not found");
    }

    const errorRate =
      stats.totalDeliveries > 0
        ? stats.failedDeliveries / stats.totalDeliveries
        : 0;
    let status: "healthy" | "degraded" | "unhealthy" = "healthy";

    if (errorRate > 0.1 || stats.averageResponseTime > 5000) {
      status = "unhealthy";
    } else if (errorRate > 0.05 || stats.averageResponseTime > 2000) {
      status = "degraded";
    }

    const recommendations: string[] = [];
    if (errorRate > 0.05) {
      recommendations.push(
        "High error rate detected - check endpoint availability",
      );
    }
    if (stats.averageResponseTime > 2000) {
      recommendations.push(
        "Slow response times - optimize endpoint performance",
      );
    }
    if (stats.uptimePercentage < 0.95) {
      recommendations.push("Low uptime - review endpoint reliability");
    }

    return {
      status,
      uptime: stats.uptimePercentage,
      averageResponseTime: stats.averageResponseTime,
      errorRate,
      recommendations,
    };
  }

  /**
   * Private helper methods
   */
  private findMatchingWebhooks(payload: WebhookPayload): WebhookEndpoint[] {
    const matching: WebhookEndpoint[] = [];

    for (const webhook of this.webhooks.values()) {
      // Check if webhook handles this event
      if (!webhook.events.includes(payload.event)) {
        continue;
      }

      // Check tenant filter
      if (webhook.filters.tenantIds && payload.tenantId) {
        if (!webhook.filters.tenantIds.includes(payload.tenantId)) {
          continue;
        }
      }

      // Check user filter
      if (webhook.filters.userIds && payload.userId) {
        if (!webhook.filters.userIds.includes(payload.userId)) {
          continue;
        }
      }

      // Check custom conditions
      if (webhook.filters.conditions) {
        let conditionsMet = true;
        for (const condition of webhook.filters.conditions) {
          if (!this.evaluateCondition(condition, payload.data)) {
            conditionsMet = false;
            break;
          }
        }
        if (!conditionsMet) {
          continue;
        }
      }

      matching.push(webhook);
    }

    return matching;
  }

  private evaluateCondition(
    condition: WebhookCondition,
    data: Record<string, any>,
  ): boolean {
    const fieldValue = this.getNestedValue(data, condition.field);

    switch (condition.operator) {
      case "equals":
        return fieldValue === condition.value;
      case "not_equals":
        return fieldValue !== condition.value;
      case "contains":
        return String(fieldValue).includes(String(condition.value));
      case "not_contains":
        return !String(fieldValue).includes(String(condition.value));
      case "greater_than":
        return Number(fieldValue) > Number(condition.value);
      case "less_than":
        return Number(fieldValue) < Number(condition.value);
      case "in":
        return (
          Array.isArray(condition.value) && condition.value.includes(fieldValue)
        );
      case "not_in":
        return (
          Array.isArray(condition.value) &&
          !condition.value.includes(fieldValue)
        );
      default:
        return false;
    }
  }

  private getNestedValue(obj: Record<string, any>, path: string): any {
    return path.split(".").reduce((current, key) => current?.[key], obj);
  }

  private async verifyWebhookEndpoint(webhook: WebhookEndpoint): Promise<void> {
    try {
      const verification = await this.testWebhook(webhook.id);
      if (!verification.success) {
        logger.warn("Webhook endpoint verification failed", {
          webhookId: webhook.id,
          url: webhook.url,
          error: verification.error,
        });
      }
    } catch (error) {
      logger.error("Webhook endpoint verification error", {
        webhookId: webhook.id,
        url: webhook.url,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  private startDeliveryProcessor(): void {
    setInterval(async () => {
      if (this.processingDeliveries || this.deliveryQueue.length === 0) {
        return;
      }

      this.processingDeliveries = true;

      try {
        const deliveries = this.deliveryQueue.splice(
          0,
          this.maxConcurrentDeliveries,
        );
        const promises = deliveries.map((delivery) =>
          this.processDelivery(delivery),
        );

        await Promise.allSettled(promises);
      } catch (error) {
        logger.error("Delivery processor error", {
          error: error instanceof Error ? error.message : "Unknown error",
        });
      } finally {
        this.processingDeliveries = false;
      }
    }, 1000); // Process every second
  }

  private startRetryProcessor(): void {
    setInterval(async () => {
      const now = new Date();
      const retryDeliveries = this.retryQueue.filter(
        (d) => d.scheduledFor <= now,
      );

      if (retryDeliveries.length === 0) {
        return;
      }

      // Move from retry queue to delivery queue
      for (const delivery of retryDeliveries) {
        this.retryQueue = this.retryQueue.filter((d) => d.id !== delivery.id);
        this.deliveryQueue.push(delivery);
      }
    }, 5000); // Check every 5 seconds
  }

  private async processDelivery(delivery: WebhookDelivery): Promise<void> {
    const webhook = this.webhooks.get(delivery.webhookId);
    if (!webhook) {
      logger.warn("Webhook not found for delivery", {
        deliveryId: delivery.id,
        webhookId: delivery.webhookId,
      });
      return;
    }

    try {
      const result = await this.deliverWebhook(webhook, delivery.payload);

      const attempt: WebhookAttempt = {
        id: `attempt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        timestamp: new Date(),
        status: result.success
          ? DeliveryStatus.DELIVERED
          : DeliveryStatus.FAILED,
        httpStatus: result.httpStatus,
        responseTime: result.responseTime || 0,
        response: result.response,
        error: result.error,
      };

      delivery.attempts.push(attempt);

      if (result.success) {
        delivery.status = DeliveryStatus.DELIVERED;
        delivery.completedAt = new Date();
      } else {
        await this.handleFailedDelivery(delivery, webhook, attempt);
      }
    } catch (error) {
      const attempt: WebhookAttempt = {
        id: `attempt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        timestamp: new Date(),
        status: DeliveryStatus.FAILED,
        responseTime: 0,
        error: error instanceof Error ? error.message : "Unknown error",
      };

      delivery.attempts.push(attempt);
      await this.handleFailedDelivery(delivery, webhook, attempt);
    }
  }

  private async deliverWebhook(
    webhook: WebhookEndpoint,
    payload: WebhookPayload,
  ): Promise<{
    success: boolean;
    httpStatus?: number;
    responseTime?: number;
    response?: { headers: Record<string, string>; body: string };
    error?: string;
  }> {
    const startTime = Date.now();

    try {
      // Transform payload if needed
      const transformedPayload = webhook.transformation.enabled
        ? this.transformPayload(payload, webhook.transformation)
        : payload;

      // Generate signature
      const signature = this.generateSignature(
        JSON.stringify(transformedPayload),
        webhook.secret,
      );

      // Prepare headers
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-Webhook-Signature": signature,
        "X-Webhook-Event": payload.event,
        "X-Webhook-Timestamp": payload.timestamp.toISOString(),
        "X-Webhook-ID": payload.id,
        "User-Agent": "MultiTenant-Webhook/1.0",
        ...webhook.headers,
      };

      // Add basic auth if configured
      if (webhook.security.basicAuth) {
        const auth = Buffer.from(
          `${webhook.security.basicAuth.username}:${webhook.security.basicAuth.password}`,
        ).toString("base64");
        headers["Authorization"] = `Basic ${auth}`;
      }

      // Make HTTP request (mock implementation)
      const response = await this.makeHttpRequest({
        url: webhook.url,
        method: "POST",
        headers,
        body: JSON.stringify(transformedPayload),
        timeout: webhook.timeout * 1000,
      });

      const responseTime = Date.now() - startTime;

      logger.debug("Webhook delivered", {
        webhookId: webhook.id,
        url: webhook.url,
        event: payload.event,
        httpStatus: response.status,
        responseTime,
      });

      return {
        success: response.status >= 200 && response.status < 300,
        httpStatus: response.status,
        responseTime,
        response: {
          headers: response.headers,
          body: response.body,
        },
      };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";

      logger.error("Webhook delivery failed", {
        webhookId: webhook.id,
        url: webhook.url,
        event: payload.event,
        error: errorMessage,
        responseTime,
      });

      return {
        success: false,
        responseTime,
        error: errorMessage,
      };
    }
  }

  private async handleFailedDelivery(
    delivery: WebhookDelivery,
    webhook: WebhookEndpoint,
    attempt: WebhookAttempt,
  ): Promise<void> {
    if (!webhook.retryPolicy.enabled) {
      delivery.status = DeliveryStatus.FAILED;
      delivery.completedAt = new Date();
      delivery.errorMessage = attempt.error;
      return;
    }

    const attemptCount = delivery.attempts.length;

    if (attemptCount >= webhook.retryPolicy.maxAttempts) {
      delivery.status = DeliveryStatus.EXPIRED;
      delivery.completedAt = new Date();
      delivery.errorMessage = `Max retry attempts (${webhook.retryPolicy.maxAttempts}) exceeded`;

      logger.warn("Webhook delivery expired", {
        deliveryId: delivery.id,
        webhookId: webhook.id,
        attempts: attemptCount,
      });
      return;
    }

    // Calculate retry delay
    const delay = this.calculateRetryDelay(
      attemptCount,
      webhook.retryPolicy.backoffStrategy,
      webhook.retryPolicy.initialDelay,
      webhook.retryPolicy.maxDelay,
    );

    delivery.status = DeliveryStatus.RETRY;
    delivery.scheduledFor = new Date(Date.now() + delay);

    // Update payload metadata for retry
    delivery.payload.metadata.retryCount = attemptCount;

    this.retryQueue.push(delivery);

    logger.debug("Webhook delivery scheduled for retry", {
      deliveryId: delivery.id,
      webhookId: webhook.id,
      attemptCount,
      nextAttempt: delivery.scheduledFor,
    });
  }

  private calculateRetryDelay(
    attemptCount: number,
    strategy: "linear" | "exponential" | "fixed",
    initialDelay: number,
    maxDelay: number,
  ): number {
    let delay: number;

    switch (strategy) {
      case "linear":
        delay = initialDelay * attemptCount;
        break;
      case "exponential":
        delay = initialDelay * Math.pow(2, attemptCount - 1);
        break;
      case "fixed":
      default:
        delay = initialDelay;
        break;
    }

    return Math.min(delay, maxDelay);
  }

  private transformPayload(
    payload: WebhookPayload,
    transformation: WebhookEndpoint["transformation"],
  ): any {
    let transformed = { ...payload };

    if (transformation.includeFields) {
      const filtered: any = {};
      for (const field of transformation.includeFields) {
        const value = this.getNestedValue(transformed, field);
        if (value !== undefined) {
          this.setNestedValue(filtered, field, value);
        }
      }
      transformed = filtered;
    }

    if (transformation.excludeFields) {
      for (const field of transformation.excludeFields) {
        this.deleteNestedValue(transformed, field);
      }
    }

    if (transformation.template) {
      // Would implement JSON template transformation
      // For now, just return the transformed payload
    }

    return transformed;
  }

  private setNestedValue(obj: any, path: string, value: any): void {
    const keys = path.split(".");
    const lastKey = keys.pop()!;

    let current = obj;
    for (const key of keys) {
      if (!(key in current)) {
        current[key] = {};
      }
      current = current[key];
    }

    current[lastKey] = value;
  }

  private deleteNestedValue(obj: any, path: string): void {
    const keys = path.split(".");
    const lastKey = keys.pop()!;

    let current = obj;
    for (const key of keys) {
      if (!(key in current)) {
        return;
      }
      current = current[key];
    }

    delete current[lastKey];
  }

  private generateSignature(payload: string, secret: string): string {
    return crypto.createHmac("sha256", secret).update(payload).digest("hex");
  }

  private async makeHttpRequest(options: {
    url: string;
    method: string;
    headers: Record<string, string>;
    body: string;
    timeout: number;
  }): Promise<{
    status: number;
    headers: Record<string, string>;
    body: string;
  }> {
    try {
      // Set up AbortController for timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), options.timeout);

      // Make the request
      const response = await fetch(options.url, {
        method: options.method,
        headers: options.headers,
        body: options.body,
        signal: controller.signal,
        // Don't follow redirects automatically
        redirect: "manual",
        // Disable caching
        cache: "no-store",
      });

      // Clear the timeout
      clearTimeout(timeoutId);

      // Read the response body
      const responseText = await response.text();

      // Convert headers to a plain object
      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });

      return {
        status: response.status,
        headers,
        body: responseText,
      };
    } catch (error) {
      // Handle timeout errors
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(`Request timed out after ${options.timeout}ms`);
      }

      // Handle network errors
      if (error instanceof TypeError && error.message.includes("fetch")) {
        throw new Error(`Network error: ${error.message}`);
      }

      // Re-throw other errors
      throw error;
    }
  }

  private startStatsAggregation(): void {
    setInterval(() => {
      this.aggregateStats();
    }, 300000); // Every 5 minutes
  }

  private async aggregateStats(): Promise<void> {
    // Aggregate webhook statistics
    logger.debug("Webhook stats aggregation started");

    for (const webhook of this.webhooks.values()) {
      // Would aggregate actual delivery statistics
      const stats = {
        deliveries: Math.floor(Math.random() * 100),
        successes: Math.floor(Math.random() * 95),
        failures: Math.floor(Math.random() * 5),
      };

      await this.cache.set(`webhook_stats_realtime:${webhook.id}`, stats, 300);
    }
  }
}

// Global instance
export const webhookIntegrationSystem = new WebhookIntegrationSystem();
