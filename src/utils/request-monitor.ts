/**
 * Request Monitoring and Analytics Utility
 */

import type { Context } from "hono";
import { logger } from "./observability";
import { getCache } from "./cache";

interface RequestMetrics {
  method: string;
  path: string;
  statusCode: number;
  duration: number;
  timestamp: number;
  userId?: string;
  tenantId?: string;
  userAgent?: string;
  ip?: string;
  size: {
    request: number;
    response: number;
  };
  error?: string;
  sqlQueries?: number;
  cacheHits?: number;
  cacheMisses?: number;
}

interface UserBehaviorPattern {
  userId: string;
  sessionId?: string;
  patterns: {
    requestFrequency: number;
    commonPaths: string[];
    peakHours: number[];
    deviceTypes: string[];
    errorRate: number;
    avgResponseTime: number;
  };
  anomalies: {
    unusualPaths: string[];
    suspiciousActivity: boolean;
    rateLimitHits: number;
    failedAuthentications: number;
  };
  lastUpdated: number;
}

export class RequestMonitor {
  private cache = getCache("request_monitor");
  private requestBuffer: RequestMetrics[] = [];
  private userBehaviorCache = new Map<string, UserBehaviorPattern>();
  private anomalyDetector = new AnomalyDetector();

  constructor() {
    this.startMetricsCollection();
  }

  async trackRequest(
    c: Context,
    startTime: number,
    endTime: number,
  ): Promise<void> {
    const duration = endTime - startTime;
    const path = new URL(c.req.url).pathname;

    const metrics: RequestMetrics = {
      method: c.req.method,
      path,
      statusCode: c.res.status,
      duration,
      timestamp: startTime,
      userId: c.get("userId"),
      tenantId: c.get("tenantId"),
      userAgent: c.req.header("user-agent"),
      ip:
        c.req.header("x-forwarded-for") ||
        c.req.header("x-real-ip") ||
        "unknown",
      size: {
        request: this.calculateRequestSize(c.req),
        response: this.calculateResponseSize(c.res),
      },
      sqlQueries: c.get("sqlQueryCount") || 0,
      cacheHits: c.get("cacheHits") || 0,
      cacheMisses: c.get("cacheMisses") || 0,
    };

    if (metrics.statusCode >= 400) {
      metrics.error = c.get("errorMessage") || "Unknown error";
    }

    this.requestBuffer.push(metrics);

    if (this.requestBuffer.length >= 100) {
      await this.processMetricsBuffer();
    }

    if (metrics.userId) {
      await this.updateUserBehavior(metrics);
    }

    await this.checkForAnomalies(metrics);
    this.logRequest(metrics);
  }

  async getUserBehaviorInsights(
    userId: string,
  ): Promise<UserBehaviorPattern | null> {
    const cached = this.userBehaviorCache.get(userId);
    if (cached && Date.now() - cached.lastUpdated < 300000) {
      return cached;
    }

    try {
      const pattern = await this.cache.get<UserBehaviorPattern>(
        `user_behavior:${userId}`,
      );
      if (pattern) {
        this.userBehaviorCache.set(userId, pattern);
        return pattern;
      }
    } catch (error) {
      logger.warn("Failed to load user behavior pattern", { userId, error });
    }

    return null;
  }

  private calculateRequestSize(req: any): number {
    const contentLength =
      req.headers?.get?.("content-length") || req.header?.("content-length");
    return contentLength ? parseInt(contentLength) : 0;
  }

  private calculateResponseSize(res: Response): number {
    const contentLength = res.headers.get("content-length");
    return contentLength ? parseInt(contentLength) : 0;
  }

  private async processMetricsBuffer(): Promise<void> {
    if (this.requestBuffer.length === 0) return;

    const batch = [...this.requestBuffer];
    this.requestBuffer = [];

    try {
      const timestamp = Date.now();
      await this.cache.set(`metrics_batch:${timestamp}`, batch, 3600, [
        "metrics",
      ]);
      logger.debug("Processed metrics batch", { count: batch.length });
    } catch (error) {
      logger.error("Failed to process metrics buffer", {
        error,
        batchSize: batch.length,
      });
    }
  }

  private async updateUserBehavior(metrics: RequestMetrics): Promise<void> {
    if (!metrics.userId) return;

    try {
      let pattern = this.userBehaviorCache.get(metrics.userId);

      if (!pattern) {
        pattern =
          (await this.cache.get<UserBehaviorPattern>(
            `user_behavior:${metrics.userId}`,
          )) || undefined;
      }

      if (!pattern) {
        pattern = this.createDefaultUserPattern(metrics.userId);
      }

      this.updatePatternWithMetrics(pattern, metrics);
      this.userBehaviorCache.set(metrics.userId, pattern);
      await this.cache.set(`user_behavior:${metrics.userId}`, pattern, 86400, [
        "user_behavior",
      ]);
    } catch (error) {
      logger.warn("Failed to update user behavior pattern", {
        userId: metrics.userId,
        error,
      });
    }
  }

  private createDefaultUserPattern(userId: string): UserBehaviorPattern {
    return {
      userId,
      patterns: {
        requestFrequency: 0,
        commonPaths: [],
        peakHours: [],
        deviceTypes: [],
        errorRate: 0,
        avgResponseTime: 0,
      },
      anomalies: {
        unusualPaths: [],
        suspiciousActivity: false,
        rateLimitHits: 0,
        failedAuthentications: 0,
      },
      lastUpdated: Date.now(),
    };
  }

  private updatePatternWithMetrics(
    pattern: UserBehaviorPattern,
    metrics: RequestMetrics,
  ): void {
    if (!pattern.patterns.commonPaths.includes(metrics.path)) {
      pattern.patterns.commonPaths.push(metrics.path);
      if (pattern.patterns.commonPaths.length > 20) {
        pattern.patterns.commonPaths = pattern.patterns.commonPaths.slice(-20);
      }
    }

    const hour = new Date(metrics.timestamp).getHours();
    if (!pattern.patterns.peakHours.includes(hour)) {
      pattern.patterns.peakHours.push(hour);
    }

    if (metrics.userAgent) {
      const deviceType = this.extractDeviceType(metrics.userAgent);
      if (deviceType && !pattern.patterns.deviceTypes.includes(deviceType)) {
        pattern.patterns.deviceTypes.push(deviceType);
      }
    }

    if (metrics.statusCode >= 400) {
      pattern.patterns.errorRate = (pattern.patterns.errorRate + 1) / 2;
    }

    pattern.patterns.avgResponseTime =
      (pattern.patterns.avgResponseTime + metrics.duration) / 2;
    pattern.lastUpdated = Date.now();
  }

  private extractDeviceType(userAgent: string): string {
    if (/Mobile|Android|iPhone|iPad/.test(userAgent)) return "mobile";
    if (/Tablet/.test(userAgent)) return "tablet";
    return "desktop";
  }

  private async checkForAnomalies(metrics: RequestMetrics): Promise<void> {
    const anomalies = await this.anomalyDetector.detect(metrics);

    if (anomalies.length > 0) {
      logger.warn("Request anomalies detected", {
        metrics: {
          path: metrics.path,
          userId: metrics.userId,
          statusCode: metrics.statusCode,
          duration: metrics.duration,
        },
        anomalies,
      });
    }
  }

  private logRequest(metrics: RequestMetrics): void {
    const logLevel =
      metrics.statusCode >= 500
        ? "error"
        : metrics.statusCode >= 400
          ? "warn"
          : metrics.duration > 2000
            ? "warn"
            : "info";

    logger[logLevel]("Request processed", {
      method: metrics.method,
      path: metrics.path,
      statusCode: metrics.statusCode,
      duration: `${metrics.duration}ms`,
      userId: metrics.userId,
      tenantId: metrics.tenantId,
      ip: metrics.ip,
      userAgent: metrics.userAgent?.substring(0, 100),
      sqlQueries: metrics.sqlQueries,
      cacheHits: metrics.cacheHits,
      cacheMisses: metrics.cacheMisses,
    });
  }

  private startMetricsCollection(): void {
    setInterval(async () => {
      await this.processMetricsBuffer();
    }, 60000);
  }
}

class AnomalyDetector {
  private thresholds = {
    responseTime: 5000,
    errorRate: 0.1,
    requestFrequency: 100,
    unusualPaths: 10,
  };

  async detect(metrics: RequestMetrics): Promise<string[]> {
    const anomalies: string[] = [];

    if (metrics.duration > this.thresholds.responseTime) {
      anomalies.push(`Unusually slow response: ${metrics.duration}ms`);
    }

    if (this.isUnusualPath(metrics.path)) {
      anomalies.push(`Unusual path accessed: ${metrics.path}`);
    }

    return anomalies;
  }

  private isUnusualPath(path: string): boolean {
    const suspiciousPatterns = [
      /\/admin\/.*/,
      /\/debug\/.*/,
      /\/\..*/,
      /\/config\/.*/,
    ];

    return suspiciousPatterns.some((pattern) => pattern.test(path));
  }
}

export const requestMonitor = new RequestMonitor();

export function createRequestMonitorMiddleware() {
  return async (c: Context, next: () => Promise<void>) => {
    const startTime = Date.now();
    await next();
    const endTime = Date.now();
    await requestMonitor.trackRequest(c, startTime, endTime);
  };
}
