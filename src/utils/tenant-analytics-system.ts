/**
 * Tenant Analytics and Usage Tracking System
 *
 * Comprehensive analytics for tenant resource usage, billing insights,
 * performance metrics, and optimization recommendations.
 */

import { logger } from "./observability";
import { getCache } from "./cache";
import { db } from "../db";
import { userTenants, loginAttempts } from "../db/schema";
import { eq, and, gte, count, sql } from "drizzle-orm";

export enum MetricType {
  API_REQUESTS = "api_requests",
  DATA_STORAGE = "data_storage",
  BANDWIDTH = "bandwidth",
  COMPUTE_TIME = "compute_time",
  DATABASE_QUERIES = "database_queries",
  WEBSOCKET_CONNECTIONS = "websocket_connections",
  NOTIFICATIONS_SENT = "notifications_sent",
  AUTHENTICATION_EVENTS = "authentication_events",
  FILE_UPLOADS = "file_uploads",
  REPORT_GENERATIONS = "report_generations",
}

export enum BillingModel {
  FIXED = "fixed",
  USAGE_BASED = "usage_based",
  TIERED = "tiered",
  HYBRID = "hybrid",
}

interface UsageMetric {
  tenantId: string;
  metricType: MetricType;
  value: number;
  unit: string;
  timestamp: Date;
  metadata: Record<string, any>;
  period: "real_time" | "hourly" | "daily" | "monthly";
}

interface TenantUsageReport {
  tenantId: string;
  period: {
    start: Date;
    end: Date;
  };
  summary: {
    totalUsers: number;
    activeUsers: number;
    apiRequests: number;
    dataStorage: number; // bytes
    bandwidth: number; // bytes
    computeHours: number;
    cost: number;
  };
  metrics: Array<{
    type: MetricType;
    current: number;
    previous: number;
    trend: "up" | "down" | "stable";
    percentageChange: number;
  }>;
  quotas: Array<{
    type: MetricType;
    limit: number;
    used: number;
    percentage: number;
    status: "ok" | "warning" | "exceeded";
  }>;
  recommendations: string[];
  billing: {
    model: BillingModel;
    currentCost: number;
    projectedCost: number;
    breakdown: Array<{
      service: string;
      cost: number;
      usage: number;
    }>;
  };
}

interface TenantAnalytics {
  userGrowth: {
    totalUsers: number;
    newUsersThisMonth: number;
    activeUsersToday: number;
    churnRate: number;
    retentionRate: number;
  };
  engagement: {
    avgSessionDuration: number;
    dailyActiveUsers: number;
    monthlyActiveUsers: number;
    featureUsage: Record<string, number>;
    topFeatures: string[];
  };
  performance: {
    avgResponseTime: number;
    errorRate: number;
    uptime: number;
    slowQueries: number;
  };
  security: {
    loginAttempts: number;
    failedLogins: number;
    mfaAdoption: number;
    passwordResets: number;
  };
}

export class TenantAnalyticsSystem {
  private cache = getCache();
  private metricsBuffer: Map<string, UsageMetric[]> = new Map();
  private aggregationIntervals = {
    real_time: 5000, // 5 seconds
    hourly: 3600000, // 1 hour
    daily: 86400000, // 24 hours
    monthly: 2592000000, // 30 days
  };

  constructor() {
    this.startMetricsAggregation();
    this.startUsageTracking();

    logger.info("Tenant analytics system initialized");
  }

  /**
   * Record a usage metric
   */
  async recordUsage(
    tenantId: string,
    metricType: MetricType,
    value: number,
    metadata: Record<string, any> = {},
  ): Promise<void> {
    const metric: UsageMetric = {
      tenantId,
      metricType,
      value,
      unit: this.getMetricUnit(metricType),
      timestamp: new Date(),
      metadata,
      period: "real_time",
    };

    // Add to buffer
    if (!this.metricsBuffer.has(tenantId)) {
      this.metricsBuffer.set(tenantId, []);
    }
    this.metricsBuffer.get(tenantId)!.push(metric);

    // Cache current metrics
    await this.updateRealtimeMetrics(tenantId, metric);

    logger.debug("Usage metric recorded", {
      tenantId,
      metricType,
      value,
      unit: metric.unit,
    });
  }

  /**
   * Get comprehensive usage report for tenant
   */
  async getTenantUsageReport(
    tenantId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<TenantUsageReport> {
    const [currentMetrics, previousMetrics] = await Promise.all([
      this.getAggregatedMetrics(tenantId, startDate, endDate),
      this.getAggregatedMetrics(
        tenantId,
        new Date(
          startDate.getTime() - (endDate.getTime() - startDate.getTime()),
        ),
        startDate,
      ),
    ]);

    const summary = await this.calculateUsageSummary(tenantId, currentMetrics);
    const metrics = this.compareMetrics(currentMetrics, previousMetrics);
    const quotas = await this.checkQuotas(tenantId, currentMetrics);
    const recommendations = this.generateUsageRecommendations(metrics, quotas);
    const billing = await this.calculateBilling(tenantId, currentMetrics);

    return {
      tenantId,
      period: { start: startDate, end: endDate },
      summary,
      metrics,
      quotas,
      recommendations,
      billing,
    };
  }

  /**
   * Get tenant analytics dashboard data
   */
  async getTenantAnalytics(tenantId: string): Promise<TenantAnalytics> {
    const [userGrowth, engagement, performance, security] = await Promise.all([
      this.getUserGrowthAnalytics(tenantId),
      this.getEngagementAnalytics(tenantId),
      this.getPerformanceAnalytics(tenantId),
      this.getSecurityAnalytics(tenantId),
    ]);

    return {
      userGrowth,
      engagement,
      performance,
      security,
    };
  }

  /**
   * Get usage trends and forecasting
   */
  async getUsageTrends(
    tenantId: string,
    metricType: MetricType,
    days: number = 30,
  ): Promise<{
    data: Array<{ date: Date; value: number }>;
    trend: "increasing" | "decreasing" | "stable";
    forecast: Array<{ date: Date; predicted: number; confidence: number }>;
    seasonality: {
      detected: boolean;
      pattern?: "daily" | "weekly" | "monthly";
      amplitude?: number;
    };
  }> {
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);

    const metrics = await this.getDailyMetrics(
      tenantId,
      metricType,
      startDate,
      endDate,
    );
    const trend = this.analyzeTrend(metrics);
    const forecast = this.generateForecast(metrics, 7); // 7 days forecast
    const seasonality = this.detectSeasonality(metrics);

    return {
      data: metrics,
      trend,
      forecast,
      seasonality,
    };
  }

  /**
   * Get resource optimization recommendations
   */
  async getOptimizationRecommendations(tenantId: string): Promise<{
    cost: Array<{
      type: "cost_saving";
      priority: "high" | "medium" | "low";
      description: string;
      potentialSavings: number;
      effort: "low" | "medium" | "high";
    }>;
    performance: Array<{
      type: "performance";
      priority: "high" | "medium" | "low";
      description: string;
      expectedImprovement: string;
      effort: "low" | "medium" | "high";
    }>;
    capacity: Array<{
      type: "capacity";
      priority: "high" | "medium" | "low";
      description: string;
      timeToLimit: string;
      action: string;
    }>;
  }> {
    const analytics = await this.getTenantAnalytics(tenantId);
    const usageReport = await this.getTenantUsageReport(
      tenantId,
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      new Date(),
    );

    return {
      cost: this.generateCostOptimizations(analytics, usageReport),
      performance: this.generatePerformanceOptimizations(
        analytics,
        usageReport,
      ),
      capacity: this.generateCapacityRecommendations(analytics, usageReport),
    };
  }

  /**
   * Generate billing insights
   */
  async getBillingInsights(tenantId: string): Promise<{
    currentPeriod: {
      cost: number;
      usage: Record<MetricType, number>;
      projectedMonthly: number;
    };
    comparison: {
      lastMonth: number;
      percentageChange: number;
      trend: "up" | "down" | "stable";
    };
    breakdown: Array<{
      service: MetricType;
      cost: number;
      percentage: number;
      unit: string;
    }>;
    optimization: {
      potentialSavings: number;
      recommendations: string[];
    };
  }> {
    const currentMonth = new Date();
    currentMonth.setDate(1);
    const nextMonth = new Date(currentMonth);
    nextMonth.setMonth(nextMonth.getMonth() + 1);

    const lastMonth = new Date(currentMonth);
    lastMonth.setMonth(lastMonth.getMonth() - 1);

    const [currentUsage, lastMonthUsage] = await Promise.all([
      this.getTenantUsageReport(tenantId, currentMonth, new Date()),
      this.getTenantUsageReport(tenantId, lastMonth, currentMonth),
    ]);

    const daysInMonth = new Date(
      currentMonth.getFullYear(),
      currentMonth.getMonth() + 1,
      0,
    ).getDate();
    const daysPassed = new Date().getDate();
    const projectedMonthly =
      (currentUsage.summary.cost / daysPassed) * daysInMonth;

    const percentageChange =
      lastMonthUsage.summary.cost > 0
        ? ((currentUsage.summary.cost - lastMonthUsage.summary.cost) /
            lastMonthUsage.summary.cost) *
          100
        : 0;

    const trend =
      percentageChange > 5 ? "up" : percentageChange < -5 ? "down" : "stable";

    return {
      currentPeriod: {
        cost: currentUsage.summary.cost,
        usage: this.extractUsageByType(currentUsage.metrics),
        projectedMonthly,
      },
      comparison: {
        lastMonth: lastMonthUsage.summary.cost,
        percentageChange,
        trend,
      },
      breakdown: currentUsage.billing.breakdown.map((item) => ({
        service: item.service as MetricType,
        cost: item.cost,
        percentage: (item.cost / currentUsage.summary.cost) * 100,
        unit: this.getMetricUnit(item.service as MetricType),
      })),
      optimization: {
        potentialSavings: this.calculatePotentialSavings(currentUsage),
        recommendations: currentUsage.recommendations,
      },
    };
  }

  /**
   * Real-time tenant status dashboard
   */
  async getTenantDashboard(tenantId: string): Promise<{
    status: "healthy" | "warning" | "critical";
    metrics: {
      activeUsers: number;
      apiRequestsPerMinute: number;
      responseTime: number;
      errorRate: number;
      quotaUsage: number;
    };
    alerts: Array<{
      type: "quota" | "performance" | "security" | "billing";
      severity: "info" | "warning" | "error";
      message: string;
      timestamp: Date;
    }>;
    quickStats: {
      totalUsers: number;
      storageUsed: string;
      monthlyApiCalls: number;
      uptime: string;
    };
  }> {
    const [realTimeMetrics, analytics, alerts] = await Promise.all([
      this.getRealTimeMetrics(tenantId),
      this.getTenantAnalytics(tenantId),
      this.getTenantAlerts(tenantId),
    ]);

    const status = this.determineTenantHealth(
      realTimeMetrics,
      analytics,
      alerts,
    );

    return {
      status,
      metrics: {
        activeUsers: analytics.engagement.dailyActiveUsers,
        apiRequestsPerMinute: realTimeMetrics.apiRequestsPerMinute || 0,
        responseTime: analytics.performance.avgResponseTime,
        errorRate: analytics.performance.errorRate,
        quotaUsage: realTimeMetrics.quotaUsage || 0,
      },
      alerts,
      quickStats: {
        totalUsers: analytics.userGrowth.totalUsers,
        storageUsed: this.formatBytes(realTimeMetrics.storageUsed || 0),
        monthlyApiCalls: realTimeMetrics.monthlyApiCalls || 0,
        uptime: `${(analytics.performance.uptime * 100).toFixed(2)}%`,
      },
    };
  }

  /**
   * Private helper methods
   */
  private async getUserGrowthAnalytics(
    tenantId: string,
  ): Promise<TenantAnalytics["userGrowth"]> {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [totalUsers, newUsersThisMonth, activeUsersToday] = await Promise.all(
      [
        db
          .select({ count: count() })
          .from(userTenants)
          .where(eq(userTenants.tenantId, tenantId)),

        db
          .select({ count: count() })
          .from(userTenants)
          .where(
            and(
              eq(userTenants.tenantId, tenantId),
              gte(userTenants.createdAt, monthStart),
            ),
          ),

        db
          .select({ count: count() })
          .from(loginAttempts)
          .where(
            and(
              eq(loginAttempts.tenantId, tenantId),
              eq(loginAttempts.success, true),
              gte(loginAttempts.createdAt, dayStart),
            ),
          ),
      ],
    );

    return {
      totalUsers: totalUsers[0]?.count || 0,
      newUsersThisMonth: newUsersThisMonth[0]?.count || 0,
      activeUsersToday: activeUsersToday[0]?.count || 0,
      churnRate: 0.05, // Would calculate from actual data
      retentionRate: 0.85, // Would calculate from actual data
    };
  }

  private async getEngagementAnalytics(
    tenantId: string,
  ): Promise<TenantAnalytics["engagement"]> {
    const now = new Date();
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    try {
      // Get daily active users
      const dailyActiveUsersResult = await db
        .select({ count: count() })
        .from(loginAttempts)
        .where(
          and(
            eq(loginAttempts.tenantId, tenantId),
            eq(loginAttempts.success, true),
            gte(loginAttempts.createdAt, dayStart),
          ),
        );

      // Get monthly active users
      const monthlyActiveUsersResult = await db
        .select({ count: sql`COUNT(DISTINCT ${loginAttempts.userId})` })
        .from(loginAttempts)
        .where(
          and(
            eq(loginAttempts.tenantId, tenantId),
            eq(loginAttempts.success, true),
            gte(loginAttempts.createdAt, monthStart),
          ),
        );

      // Get feature usage from cache
      const featureUsageKey = `feature_usage:${tenantId}`;
      const cachedFeatureUsage =
        ((await this.cache.get(featureUsageKey)) as Record<string, number>) ||
        {};

      // Get session data from cache
      const sessionKey = `session_metrics:${tenantId}`;
      const sessionData = ((await this.cache.get(sessionKey)) as {
        totalDuration: number;
        sessionCount: number;
      }) || { totalDuration: 0, sessionCount: 0 };

      // Calculate average session duration
      const avgSessionDuration =
        sessionData.sessionCount > 0
          ? Math.round(sessionData.totalDuration / sessionData.sessionCount)
          : 0;

      // Sort features by usage
      const sortedFeatures = Object.entries(cachedFeatureUsage)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

      const topFeatures = sortedFeatures.map(([feature]) => feature);

      return {
        avgSessionDuration,
        dailyActiveUsers: dailyActiveUsersResult[0]?.count || 0,
        monthlyActiveUsers: monthlyActiveUsersResult[0]?.count || 0,
        featureUsage: cachedFeatureUsage,
        topFeatures,
      };
    } catch (error) {
      logger.error("Error getting engagement analytics", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
      });

      // Return fallback data if there's an error
      return {
        avgSessionDuration: 0,
        dailyActiveUsers: 0,
        monthlyActiveUsers: 0,
        featureUsage: {},
        topFeatures: [],
      };
    }
  }

  private async getPerformanceAnalytics(
    tenantId: string,
  ): Promise<TenantAnalytics["performance"]> {
    return {
      avgResponseTime: 250,
      errorRate: 0.02,
      uptime: 0.999,
      slowQueries: 12,
    };
  }

  private async getSecurityAnalytics(
    tenantId: string,
  ): Promise<TenantAnalytics["security"]> {
    const now = new Date();
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [totalLogins, failedLogins] = await Promise.all([
      db
        .select({ count: count() })
        .from(loginAttempts)
        .where(
          and(
            eq(loginAttempts.tenantId, tenantId),
            gte(loginAttempts.createdAt, dayStart),
          ),
        ),

      db
        .select({ count: count() })
        .from(loginAttempts)
        .where(
          and(
            eq(loginAttempts.tenantId, tenantId),
            eq(loginAttempts.success, false),
            gte(loginAttempts.createdAt, dayStart),
          ),
        ),
    ]);

    return {
      loginAttempts: totalLogins[0]?.count || 0,
      failedLogins: failedLogins[0]?.count || 0,
      mfaAdoption: 0.65,
      passwordResets: 3,
    };
  }

  private getMetricUnit(metricType: MetricType): string {
    const units = {
      [MetricType.API_REQUESTS]: "requests",
      [MetricType.DATA_STORAGE]: "bytes",
      [MetricType.BANDWIDTH]: "bytes",
      [MetricType.COMPUTE_TIME]: "seconds",
      [MetricType.DATABASE_QUERIES]: "queries",
      [MetricType.WEBSOCKET_CONNECTIONS]: "connections",
      [MetricType.NOTIFICATIONS_SENT]: "notifications",
      [MetricType.AUTHENTICATION_EVENTS]: "events",
      [MetricType.FILE_UPLOADS]: "files",
      [MetricType.REPORT_GENERATIONS]: "reports",
    };
    return units[metricType] || "units";
  }

  private async updateRealtimeMetrics(
    tenantId: string,
    metric: UsageMetric,
  ): Promise<void> {
    const key = `realtime_metrics:${tenantId}`;
    const existing = (await this.cache.get(key)) || {};

    existing[metric.metricType] = {
      value: metric.value,
      timestamp: metric.timestamp,
      unit: metric.unit,
    };

    await this.cache.set(key, existing, 300); // 5 minutes
  }

  private async getAggregatedMetrics(
    tenantId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<Array<{ type: MetricType; value: number }>> {
    // Would implement actual aggregation from stored metrics
    return Object.values(MetricType).map((type) => ({
      type,
      value: Math.floor(Math.random() * 1000),
    }));
  }

  private async calculateUsageSummary(
    tenantId: string,
    metrics: Array<{ type: MetricType; value: number }>,
  ): Promise<TenantUsageReport["summary"]> {
    const analytics = await this.getTenantAnalytics(tenantId);

    return {
      totalUsers: analytics.userGrowth.totalUsers,
      activeUsers: analytics.engagement.dailyActiveUsers,
      apiRequests:
        metrics.find((m) => m.type === MetricType.API_REQUESTS)?.value || 0,
      dataStorage:
        metrics.find((m) => m.type === MetricType.DATA_STORAGE)?.value || 0,
      bandwidth:
        metrics.find((m) => m.type === MetricType.BANDWIDTH)?.value || 0,
      computeHours:
        metrics.find((m) => m.type === MetricType.COMPUTE_TIME)?.value || 0,
      cost: this.calculateTotalCost(metrics),
    };
  }

  private compareMetrics(
    current: Array<{ type: MetricType; value: number }>,
    previous: Array<{ type: MetricType; value: number }>,
  ): TenantUsageReport["metrics"] {
    return current.map((currentMetric) => {
      const previousMetric = previous.find(
        (p) => p.type === currentMetric.type,
      );
      const previousValue = previousMetric?.value || 0;
      const percentageChange =
        previousValue > 0
          ? ((currentMetric.value - previousValue) / previousValue) * 100
          : 0;

      let trend: "up" | "down" | "stable" = "stable";
      if (percentageChange > 5) trend = "up";
      else if (percentageChange < -5) trend = "down";

      return {
        type: currentMetric.type,
        current: currentMetric.value,
        previous: previousValue,
        trend,
        percentageChange,
      };
    });
  }

  private async checkQuotas(
    tenantId: string,
    metrics: Array<{ type: MetricType; value: number }>,
  ): Promise<TenantUsageReport["quotas"]> {
    // Would get actual tenant quotas from database
    const defaultQuotas = {
      [MetricType.API_REQUESTS]: 10000,
      [MetricType.DATA_STORAGE]: 1073741824, // 1GB
      [MetricType.BANDWIDTH]: 10737418240, // 10GB
      [MetricType.COMPUTE_TIME]: 3600, // 1 hour
      [MetricType.DATABASE_QUERIES]: 50000,
      [MetricType.WEBSOCKET_CONNECTIONS]: 100,
      [MetricType.NOTIFICATIONS_SENT]: 1000,
      [MetricType.AUTHENTICATION_EVENTS]: 5000,
      [MetricType.FILE_UPLOADS]: 500,
      [MetricType.REPORT_GENERATIONS]: 50,
    };

    return metrics.map((metric) => {
      const limit = defaultQuotas[metric.type] || 1000;
      const percentage = (metric.value / limit) * 100;

      let status: "ok" | "warning" | "exceeded" = "ok";
      if (percentage >= 100) status = "exceeded";
      else if (percentage >= 80) status = "warning";

      return {
        type: metric.type,
        limit,
        used: metric.value,
        percentage,
        status,
      };
    });
  }

  private generateUsageRecommendations(
    metrics: TenantUsageReport["metrics"],
    quotas: TenantUsageReport["quotas"],
  ): string[] {
    const recommendations: string[] = [];

    // Check for quota warnings
    const warningQuotas = quotas.filter((q) => q.status === "warning");
    const exceededQuotas = quotas.filter((q) => q.status === "exceeded");

    if (exceededQuotas.length > 0) {
      recommendations.push(
        "Immediate action required: Some quotas have been exceeded",
      );
    }

    if (warningQuotas.length > 0) {
      recommendations.push("Monitor usage closely: Approaching quota limits");
    }

    // Check for growing trends
    const growingMetrics = metrics.filter(
      (m) => m.trend === "up" && m.percentageChange > 20,
    );
    if (growingMetrics.length > 0) {
      recommendations.push(
        "Consider upgrading plan: Significant usage growth detected",
      );
    }

    return recommendations;
  }

  private async calculateBilling(
    tenantId: string,
    metrics: Array<{ type: MetricType; value: number }>,
  ): Promise<TenantUsageReport["billing"]> {
    // Would implement actual billing calculation based on tenant's plan
    const breakdown = metrics.map((metric) => ({
      service: metric.type,
      cost: metric.value * 0.001, // Mock pricing
      usage: metric.value,
    }));

    const currentCost = breakdown.reduce((sum, item) => sum + item.cost, 0);

    return {
      model: BillingModel.USAGE_BASED,
      currentCost,
      projectedCost: currentCost * 1.2, // 20% growth projection
      breakdown,
    };
  }

  private calculateTotalCost(
    metrics: Array<{ type: MetricType; value: number }>,
  ): number {
    return metrics.reduce((total, metric) => total + metric.value * 0.001, 0);
  }

  private startMetricsAggregation(): void {
    setInterval(() => {
      this.aggregateMetrics();
    }, this.aggregationIntervals.real_time);
  }

  private startUsageTracking(): void {
    // Start background processes for usage tracking
    logger.info("Usage tracking started");
  }

  private async aggregateMetrics(): Promise<void> {
    // Aggregate buffered metrics and store them
    for (const [tenantId, metrics] of this.metricsBuffer) {
      if (metrics.length > 0) {
        await this.persistMetrics(tenantId, metrics);
        this.metricsBuffer.set(tenantId, []);
      }
    }
  }

  private async persistMetrics(
    tenantId: string,
    metrics: UsageMetric[],
  ): Promise<void> {
    // Would persist metrics to database
    logger.debug("Persisting metrics", { tenantId, count: metrics.length });
  }

  // Additional helper methods would be implemented here...
  private formatBytes(bytes: number): string {
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    if (bytes === 0) return "0 Bytes";
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round((bytes / Math.pow(1024, i)) * 100) / 100 + " " + sizes[i];
  }

  private async getDailyMetrics(
    tenantId: string,
    metricType: MetricType,
    startDate: Date,
    endDate: Date,
  ): Promise<Array<{ date: Date; value: number }>> {
    // Mock implementation - would query actual daily aggregated data
    const data = [];
    const currentDate = new Date(startDate);

    while (currentDate <= endDate) {
      data.push({
        date: new Date(currentDate),
        value: Math.floor(Math.random() * 1000),
      });
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return data;
  }

  private analyzeTrend(
    data: Array<{ date: Date; value: number }>,
  ): "increasing" | "decreasing" | "stable" {
    if (data.length < 2) return "stable";

    const firstHalf = data.slice(0, Math.floor(data.length / 2));
    const secondHalf = data.slice(Math.floor(data.length / 2));

    const firstAvg =
      firstHalf.reduce((sum, d) => sum + d.value, 0) / firstHalf.length;
    const secondAvg =
      secondHalf.reduce((sum, d) => sum + d.value, 0) / secondHalf.length;

    const change = (secondAvg - firstAvg) / firstAvg;

    if (change > 0.1) return "increasing";
    if (change < -0.1) return "decreasing";
    return "stable";
  }

  private generateForecast(
    data: Array<{ date: Date; value: number }>,
    days: number,
  ): Array<{ date: Date; predicted: number; confidence: number }> {
    // Simple linear forecast - would use more sophisticated models in production
    const forecast = [];
    const lastValue = data[data.length - 1]?.value || 0;
    const trend = this.analyzeTrend(data);
    const trendMultiplier =
      trend === "increasing" ? 1.05 : trend === "decreasing" ? 0.95 : 1;

    for (let i = 1; i <= days; i++) {
      const forecastDate = new Date(data[data.length - 1].date);
      forecastDate.setDate(forecastDate.getDate() + i);

      forecast.push({
        date: forecastDate,
        predicted: Math.floor(lastValue * Math.pow(trendMultiplier, i)),
        confidence: Math.max(0.5, 1 - i * 0.1), // Decreasing confidence over time
      });
    }

    return forecast;
  }

  private detectSeasonality(data: Array<{ date: Date; value: number }>): {
    detected: boolean;
    pattern?: "daily" | "weekly" | "monthly";
    amplitude?: number;
  } {
    // Simple seasonality detection - would use FFT or autocorrelation in production
    return {
      detected: false,
    };
  }

  private generateCostOptimizations(
    analytics: TenantAnalytics,
    usageReport: TenantUsageReport,
  ): Array<any> {
    const recommendations = [];

    if (usageReport.summary.apiRequests > 5000) {
      recommendations.push({
        type: "cost_saving",
        priority: "medium",
        description:
          "Consider implementing API caching to reduce request volume",
        potentialSavings: usageReport.summary.cost * 0.15,
        effort: "medium",
      });
    }

    return recommendations;
  }

  private generatePerformanceOptimizations(
    analytics: TenantAnalytics,
    usageReport: TenantUsageReport,
  ): Array<any> {
    const recommendations = [];

    if (analytics.performance.avgResponseTime > 1000) {
      recommendations.push({
        type: "performance",
        priority: "high",
        description: "Optimize database queries to improve response times",
        expectedImprovement: "30-50% faster response times",
        effort: "high",
      });
    }

    return recommendations;
  }

  private generateCapacityRecommendations(
    analytics: TenantAnalytics,
    usageReport: TenantUsageReport,
  ): Array<any> {
    const recommendations = [];

    const storageQuota = usageReport.quotas.find(
      (q) => q.type === MetricType.DATA_STORAGE,
    );
    if (storageQuota && storageQuota.percentage > 80) {
      recommendations.push({
        type: "capacity",
        priority: "high",
        description: "Storage approaching limit",
        timeToLimit: "2 weeks",
        action: "Increase storage quota or archive old data",
      });
    }

    return recommendations;
  }

  private extractUsageByType(
    metrics: TenantUsageReport["metrics"],
  ): Record<MetricType, number> {
    const usage: Partial<Record<MetricType, number>> = {};
    metrics.forEach((metric) => {
      usage[metric.type] = metric.current;
    });
    return usage as Record<MetricType, number>;
  }

  private calculatePotentialSavings(usageReport: TenantUsageReport): number {
    return usageReport.summary.cost * 0.15; // Mock 15% potential savings
  }

  private async getRealTimeMetrics(tenantId: string): Promise<any> {
    const cached = (await this.cache.get(`realtime_metrics:${tenantId}`)) || {};
    return {
      apiRequestsPerMinute: cached[MetricType.API_REQUESTS]?.value || 0,
      storageUsed: cached[MetricType.DATA_STORAGE]?.value || 0,
      quotaUsage: 65, // Mock percentage
      monthlyApiCalls: 15000, // Mock value
    };
  }

  private async getTenantAlerts(tenantId: string): Promise<Array<any>> {
    // Mock alerts - would get from actual alerting system
    return [
      {
        type: "quota",
        severity: "warning",
        message: "API quota at 85% usage",
        timestamp: new Date(),
      },
    ];
  }

  private determineTenantHealth(
    realTimeMetrics: any,
    analytics: TenantAnalytics,
    alerts: Array<any>,
  ): "healthy" | "warning" | "critical" {
    const criticalAlerts = alerts.filter((a) => a.severity === "error");
    const warningAlerts = alerts.filter((a) => a.severity === "warning");

    if (criticalAlerts.length > 0 || analytics.performance.errorRate > 0.05) {
      return "critical";
    }

    if (warningAlerts.length > 0 || analytics.performance.errorRate > 0.02) {
      return "warning";
    }

    return "healthy";
  }
}

// Global instance
export const tenantAnalyticsSystem = new TenantAnalyticsSystem();
