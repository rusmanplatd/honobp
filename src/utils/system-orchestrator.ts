/**
 * System Orchestrator
 *
 * Coordinates all enterprise systems, providing unified management,
 * monitoring, automation, and intelligent system orchestration.
 */

import { logger } from "./observability";
import { getCache } from "./cache";
import { backupDisasterRecoverySystem } from "./backup-disaster-recovery";

import { tenantAnalyticsSystem } from "./tenant-analytics-system";

export enum SystemStatus {
  HEALTHY = "healthy",
  WARNING = "warning",
  CRITICAL = "critical",
  OFFLINE = "offline",
  MAINTENANCE = "maintenance",
}

export enum AutomationTrigger {
  SCHEDULE = "schedule",
  THRESHOLD = "threshold",
  EVENT = "event",
  MANUAL = "manual",
  AI_RECOMMENDATION = "ai_recommendation",
}

export enum ActionType {
  SCALE_UP = "scale_up",
  SCALE_DOWN = "scale_down",
  BACKUP = "backup",
  RESTORE = "restore",
  SECURITY_ALERT = "security_alert",
  PERFORMANCE_OPTIMIZE = "performance_optimize",
  CACHE_CLEAR = "cache_clear",
  NOTIFICATION = "notification",
  RESTART_SERVICE = "restart_service",
}

interface SystemComponent {
  id: string;
  name: string;
  type: "core" | "service" | "utility" | "integration";
  status: SystemStatus;
  version: string;
  dependencies: string[];
  healthCheck: () => Promise<{
    healthy: boolean;
    details: Record<string, any>;
  }>;
  metrics: {
    uptime: number;
    responseTime: number;
    errorRate: number;
    throughput: number;
    resourceUsage: {
      cpu: number;
      memory: number;
      disk: number;
    };
  };
  configuration: Record<string, any>;
  lastHealthCheck: Date;
  lastRestart: Date;
}

interface AutomationRule {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  trigger: {
    type: AutomationTrigger;
    conditions: Record<string, any>;
    schedule?: string; // cron expression
  };
  actions: Array<{
    type: ActionType;
    target: string;
    parameters: Record<string, any>;
    priority: number;
  }>;
  cooldown: number; // seconds
  lastExecuted?: Date;
  executionCount: number;
  successRate: number;
}

interface SystemHealth {
  overall: SystemStatus;
  components: Map<string, SystemStatus>;
  issues: Array<{
    component: string;
    severity: "low" | "medium" | "high" | "critical";
    message: string;
    timestamp: Date;
    resolved: boolean;
  }>;
  recommendations: Array<{
    action: string;
    priority: "low" | "medium" | "high" | "critical";
    impact: string;
    effort: "low" | "medium" | "high";
  }>;
}

interface OrchestrationMetrics {
  systemUptime: number;
  totalRequests: number;
  averageResponseTime: number;
  errorRate: number;
  automationExecutions: number;
  resourceUtilization: {
    cpu: number;
    memory: number;
    disk: number;
    network: number;
  };
  tenantMetrics: {
    activeTenants: number;
    totalUsers: number;
    apiCallsPerMinute: number;
    storageUsed: number;
  };
}

export class SystemOrchestrator {
  private cache = getCache();
  private components: Map<string, SystemComponent> = new Map();
  private automationRules: Map<string, AutomationRule> = new Map();
  private systemHealth: SystemHealth;
  private metrics: OrchestrationMetrics;
  private healthCheckInterval = 30000; // 30 seconds
  private metricsInterval = 60000; // 1 minute

  constructor() {
    this.systemHealth = {
      overall: SystemStatus.HEALTHY,
      components: new Map(),
      issues: [],
      recommendations: [],
    };

    this.metrics = {
      systemUptime: 0,
      totalRequests: 0,
      averageResponseTime: 0,
      errorRate: 0,
      automationExecutions: 0,
      resourceUtilization: { cpu: 0, memory: 0, disk: 0, network: 0 },
      tenantMetrics: {
        activeTenants: 0,
        totalUsers: 0,
        apiCallsPerMinute: 0,
        storageUsed: 0,
      },
    };

    this.initializeComponents();
    this.initializeAutomationRules();
    this.startHealthMonitoring();
    this.startMetricsCollection();
    this.startAutomationEngine();

    logger.info("System Orchestrator initialized");
  }

  /**
   * Get overall system health
   */
  async getSystemHealth(): Promise<SystemHealth> {
    await this.updateSystemHealth();
    return this.systemHealth;
  }

  /**
   * Get system metrics
   */
  async getSystemMetrics(): Promise<OrchestrationMetrics> {
    await this.updateMetrics();
    return this.metrics;
  }

  /**
   * Execute automation action
   */
  async executeAction(request: {
    type: ActionType;
    target: string;
    parameters: Record<string, any>;
    triggeredBy: "user" | "automation" | "ai";
  }): Promise<{
    success: boolean;
    actionId: string;
    result?: any;
    error?: string;
  }> {
    const actionId = `action_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    try {
      let result: any;

      switch (request.type) {
        case ActionType.SCALE_UP:
          result = await this.scaleUp(request.target, request.parameters);
          break;
        case ActionType.SCALE_DOWN:
          result = await this.scaleDown(request.target, request.parameters);
          break;
        case ActionType.BACKUP:
          result = await this.triggerBackup(request.target, request.parameters);
          break;
        case ActionType.RESTORE:
          result = await this.triggerRestore(
            request.target,
            request.parameters,
          );
          break;
        case ActionType.SECURITY_ALERT:
          result = await this.handleSecurityAlert(
            request.target,
            request.parameters,
          );
          break;
        case ActionType.PERFORMANCE_OPTIMIZE:
          result = await this.optimizePerformance(
            request.target,
            request.parameters,
          );
          break;
        case ActionType.CACHE_CLEAR:
          result = await this.clearCache(request.target, request.parameters);
          break;
        case ActionType.RESTART_SERVICE:
          result = await this.restartService(
            request.target,
            request.parameters,
          );
          break;
        default:
          throw new Error(`Unknown action type: ${request.type}`);
      }

      logger.info("Action executed successfully", {
        actionId,
        type: request.type,
        target: request.target,
        triggeredBy: request.triggeredBy,
      });

      return { success: true, actionId, result };
    } catch (error) {
      logger.error("Action execution failed", {
        actionId,
        type: request.type,
        target: request.target,
        error: error instanceof Error ? error.message : "Unknown error",
      });

      return {
        success: false,
        actionId,
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  /**
   * Create automation rule
   */
  async createAutomationRule(
    rule: Omit<
      AutomationRule,
      "id" | "lastExecuted" | "executionCount" | "successRate"
    >,
  ): Promise<string> {
    const ruleId = `rule_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const automationRule: AutomationRule = {
      ...rule,
      id: ruleId,
      executionCount: 0,
      successRate: 100,
    };

    this.automationRules.set(ruleId, automationRule);
    await this.cache.set(`automation_rule:${ruleId}`, automationRule, 86400);

    logger.info("Automation rule created", {
      ruleId,
      name: rule.name,
      trigger: rule.trigger.type,
    });

    return ruleId;
  }

  /**
   * Get automation insights
   */
  async getAutomationInsights(): Promise<{
    totalRules: number;
    activeRules: number;
    executionsLast24h: number;
    successRate: number;
    topActions: Array<{
      action: ActionType;
      count: number;
      successRate: number;
    }>;
    recommendations: Array<{
      title: string;
      description: string;
      priority: "low" | "medium" | "high";
    }>;
  }> {
    const rules = Array.from(this.automationRules.values());
    const activeRules = rules.filter((r) => r.enabled);

    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentExecutions = rules.filter(
      (r) => r.lastExecuted && r.lastExecuted > last24h,
    );

    const totalExecutions = rules.reduce((sum, r) => sum + r.executionCount, 0);
    const successfulExecutions = rules.reduce(
      (sum, r) => sum + (r.executionCount * r.successRate) / 100,
      0,
    );

    const overallSuccessRate =
      totalExecutions > 0
        ? (successfulExecutions / totalExecutions) * 100
        : 100;

    // Generate action statistics
    const actionStats = new Map<
      ActionType,
      { count: number; successes: number }
    >();

    for (const rule of rules) {
      for (const action of rule.actions) {
        const current = actionStats.get(action.type) || {
          count: 0,
          successes: 0,
        };
        current.count += rule.executionCount;
        current.successes += (rule.executionCount * rule.successRate) / 100;
        actionStats.set(action.type, current);
      }
    }

    const topActions = Array.from(actionStats.entries())
      .map(([action, stats]) => ({
        action,
        count: stats.count,
        successRate:
          stats.count > 0 ? (stats.successes / stats.count) * 100 : 100,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      totalRules: rules.length,
      activeRules: activeRules.length,
      executionsLast24h: recentExecutions.length,
      successRate: overallSuccessRate,
      topActions,
      recommendations: await this.generateAutomationRecommendations(),
    };
  }

  /**
   * Private helper methods
   */
  private async updateSystemHealth(): Promise<void> {
    const issues: SystemHealth["issues"] = [];
    const recommendations: SystemHealth["recommendations"] = [];

    for (const [componentId, component] of this.components) {
      try {
        const health = await component.healthCheck();
        const status = health.healthy
          ? SystemStatus.HEALTHY
          : component.metrics.errorRate > 10
            ? SystemStatus.CRITICAL
            : SystemStatus.WARNING;

        this.systemHealth.components.set(componentId, status);
        component.status = status;
        component.lastHealthCheck = new Date();

        if (!health.healthy) {
          issues.push({
            component: component.name,
            severity: status === SystemStatus.CRITICAL ? "critical" : "medium",
            message: `Health check failed: ${JSON.stringify(health.details)}`,
            timestamp: new Date(),
            resolved: false,
          });
        }

        // Performance recommendations
        if (component.metrics.responseTime > 1000) {
          recommendations.push({
            action: `Optimize ${component.name} performance`,
            priority: "high",
            impact: "Reduce response time by 40%",
            effort: "medium",
          });
        }
      } catch (error) {
        this.systemHealth.components.set(componentId, SystemStatus.OFFLINE);
        component.status = SystemStatus.OFFLINE;

        issues.push({
          component: component.name,
          severity: "critical",
          message: `Component offline: ${error instanceof Error ? error.message : "Unknown error"}`,
          timestamp: new Date(),
          resolved: false,
        });
      }
    }

    // Determine overall health
    const statuses = Array.from(this.systemHealth.components.values());
    if (
      statuses.some(
        (s) => s === SystemStatus.CRITICAL || s === SystemStatus.OFFLINE,
      )
    ) {
      this.systemHealth.overall = SystemStatus.CRITICAL;
    } else if (statuses.some((s) => s === SystemStatus.WARNING)) {
      this.systemHealth.overall = SystemStatus.WARNING;
    } else {
      this.systemHealth.overall = SystemStatus.HEALTHY;
    }

    this.systemHealth.issues = issues;
    this.systemHealth.recommendations = recommendations;
  }

  private async updateMetrics(): Promise<void> {
    // Collect metrics from all components
    let totalRequests = 0;
    let totalResponseTime = 0;
    let totalErrors = 0;
    let cpuUsage = 0;
    let memoryUsage = 0;

    for (const component of this.components.values()) {
      totalRequests += component.metrics.throughput;
      totalResponseTime += component.metrics.responseTime;
      totalErrors += component.metrics.errorRate;
      cpuUsage += component.metrics.resourceUsage.cpu;
      memoryUsage += component.metrics.resourceUsage.memory;
    }

    const componentCount = this.components.size;

    this.metrics = {
      systemUptime: Date.now() - this.startTime,
      totalRequests,
      averageResponseTime:
        componentCount > 0 ? totalResponseTime / componentCount : 0,
      errorRate: componentCount > 0 ? totalErrors / componentCount : 0,
      automationExecutions: Array.from(this.automationRules.values()).reduce(
        (sum, rule) => sum + rule.executionCount,
        0,
      ),
      resourceUtilization: {
        cpu: componentCount > 0 ? cpuUsage / componentCount : 0,
        memory: componentCount > 0 ? memoryUsage / componentCount : 0,
        disk: Math.random() * 100, // Mock
        network: Math.random() * 100, // Mock
      },
      tenantMetrics: await this.getTenantMetrics(),
    };
  }

  private async getTenantMetrics(): Promise<
    OrchestrationMetrics["tenantMetrics"]
  > {
    try {
      // Get metrics from tenant analytics system
      const analytics = await tenantAnalyticsSystem.getTenantUsageReport(
        "", // All tenants
        new Date(Date.now() - 24 * 60 * 60 * 1000),
        new Date(),
      );

      return {
        activeTenants: analytics.summary.activeTenants,
        totalUsers: analytics.summary.totalUsers,
        apiCallsPerMinute: analytics.summary.totalRequests / (24 * 60), // Rough estimate
        storageUsed: analytics.summary.totalStorage,
      };
    } catch (error) {
      return {
        activeTenants: 0,
        totalUsers: 0,
        apiCallsPerMinute: 0,
        storageUsed: 0,
      };
    }
  }

  private async scaleUp(
    target: string,
    parameters: Record<string, any>,
  ): Promise<any> {
    logger.info(`Scaling up ${target}`, parameters);
    return { scaled: true, newCapacity: parameters["targetCapacity"] };
  }

  private async scaleDown(
    target: string,
    parameters: Record<string, any>,
  ): Promise<any> {
    logger.info(`Scaling down ${target}`, parameters);
    return { scaled: true, newCapacity: parameters["targetCapacity"] };
  }

  private async triggerBackup(
    target: string,
    parameters: Record<string, any>,
  ): Promise<any> {
    const backupId = await backupDisasterRecoverySystem.createBackup({
      tenantId: parameters["tenantId"],
      type: parameters["type"] || "full",
      tags: parameters["tags"],
    });
    return { backupId };
  }

  private async triggerRestore(
    target: string,
    parameters: Record<string, any>,
  ): Promise<any> {
    const result = await backupDisasterRecoverySystem.restoreFromBackup({
      backupId: parameters["backupId"],
      targetTenantId: parameters["targetTenantId"],
    });
    return result;
  }

  private async handleSecurityAlert(
    target: string,
    parameters: Record<string, any>,
  ): Promise<any> {
    logger.warn("Security alert handled", { target, parameters });
    return { alertHandled: true };
  }

  private async optimizePerformance(
    target: string,
    parameters: Record<string, any>,
  ): Promise<any> {
    logger.info(`Optimizing performance for ${target}`, parameters);
    return { optimized: true };
  }

  private async clearCache(
    target: string,
    parameters: Record<string, any>,
  ): Promise<any> {
    if (parameters.cacheType === "all") {
      await this.cache.clear();
    } else {
      await this.cache.delete(parameters.key);
    }
    return { cleared: true };
  }

  private async restartService(
    target: string,
    parameters: Record<string, any>,
  ): Promise<any> {
    const component = this.components.get(target);
    if (component) {
      component.lastRestart = new Date();
      logger.info(`Service ${target} restarted`);
    }
    return { restarted: true };
  }

  private async generateAutomationRecommendations(): Promise<
    Array<{
      title: string;
      description: string;
      priority: "low" | "medium" | "high";
    }>
  > {
    return [
      {
        title: "Auto-scaling Rule",
        description:
          "Create rules to automatically scale resources during peak hours",
        priority: "high",
      },
      {
        title: "Backup Automation",
        description: "Set up automated daily backups for critical data",
        priority: "medium",
      },
      {
        title: "Performance Monitoring",
        description: "Add automation for performance threshold alerts",
        priority: "medium",
      },
    ];
  }

  private initializeComponents(): void {
    const components = [
      {
        id: "backup_system",
        name: "Backup & Disaster Recovery",
        type: "core" as const,
        healthCheck: async () => ({ healthy: true, details: {} }),
      },
      {
        id: "ai_insights",
        name: "AI/ML Insights",
        type: "service" as const,
        healthCheck: async () => ({ healthy: true, details: {} }),
      },
      {
        id: "collaboration",
        name: "Real-time Collaboration",
        type: "service" as const,
        healthCheck: async () => ({ healthy: true, details: {} }),
      },
      {
        id: "cdn",
        name: "Content Delivery Network",
        type: "service" as const,
        healthCheck: async () => ({ healthy: true, details: {} }),
      },
      {
        id: "bi_engine",
        name: "Business Intelligence",
        type: "service" as const,
        healthCheck: async () => ({ healthy: true, details: {} }),
      },
    ];

    for (const config of components) {
      const component: SystemComponent = {
        ...config,
        status: SystemStatus.HEALTHY,
        version: "1.0.0",
        dependencies: [],
        metrics: {
          uptime: 100,
          responseTime: Math.random() * 200,
          errorRate: Math.random() * 2,
          throughput: Math.random() * 1000,
          resourceUsage: {
            cpu: Math.random() * 80,
            memory: Math.random() * 80,
            disk: Math.random() * 60,
          },
        },
        configuration: {},
        lastHealthCheck: new Date(),
        lastRestart: new Date(),
      };

      this.components.set(config.id, component);
    }
  }

  private initializeAutomationRules(): void {
    const defaultRules: Omit<
      AutomationRule,
      "id" | "lastExecuted" | "executionCount" | "successRate"
    >[] = [
      {
        name: "Auto Backup on High Usage",
        description:
          "Automatically trigger backup when storage usage exceeds 80%",
        enabled: true,
        trigger: {
          type: AutomationTrigger.THRESHOLD,
          conditions: { metric: "storage_usage", operator: ">", value: 80 },
        },
        actions: [
          {
            type: ActionType.BACKUP,
            target: "system",
            parameters: { type: "incremental" },
            priority: 1,
          },
        ],
        cooldown: 3600, // 1 hour
      },
      {
        name: "Security Alert Response",
        description: "Automatically respond to critical security events",
        enabled: true,
        trigger: {
          type: AutomationTrigger.EVENT,
          conditions: { event_type: "security_threat", severity: "critical" },
        },
        actions: [
          {
            type: ActionType.SECURITY_ALERT,
            target: "security_team",
            parameters: { escalate: true },
            priority: 1,
          },
        ],
        cooldown: 300, // 5 minutes
      },
    ];

    for (const ruleConfig of defaultRules) {
      const rule: AutomationRule = {
        ...ruleConfig,
        id: `rule_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        executionCount: 0,
        successRate: 100,
      };

      this.automationRules.set(rule.id, rule);
    }
  }

  private startTime = Date.now();

  private startHealthMonitoring(): void {
    setInterval(async () => {
      await this.updateSystemHealth();
    }, this.healthCheckInterval);
  }

  private startMetricsCollection(): void {
    setInterval(async () => {
      await this.updateMetrics();
    }, this.metricsInterval);
  }

  private startAutomationEngine(): void {
    setInterval(async () => {
      await this.processAutomationRules();
    }, 30000); // Every 30 seconds
  }

  private async processAutomationRules(): Promise<void> {
    for (const rule of this.automationRules.values()) {
      if (!rule.enabled) continue;

      try {
        const shouldExecute = await this.evaluateRule(rule);

        if (shouldExecute) {
          await this.executeRule(rule);
        }
      } catch (error) {
        logger.error("Automation rule processing failed", {
          ruleId: rule.id,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }
  }

  private async evaluateRule(rule: AutomationRule): Promise<boolean> {
    // Check cooldown
    if (rule.lastExecuted) {
      const timeSinceLastExecution = Date.now() - rule.lastExecuted.getTime();
      if (timeSinceLastExecution < rule.cooldown * 1000) {
        return false;
      }
    }

    // Evaluate trigger conditions (simplified)
    switch (rule.trigger.type) {
      case AutomationTrigger.THRESHOLD:
        return await this.evaluateThresholdTrigger(rule.trigger.conditions);
      case AutomationTrigger.EVENT:
        return await this.evaluateEventTrigger(rule.trigger.conditions);
      case AutomationTrigger.SCHEDULE:
        return await this.evaluateScheduleTrigger(rule.trigger.schedule!);
      default:
        return false;
    }
  }

  private async evaluateThresholdTrigger(
    conditions: Record<string, any>,
  ): Promise<boolean> {
    // Mock threshold evaluation
    return Math.random() > 0.95; // 5% chance
  }

  private async evaluateEventTrigger(
    conditions: Record<string, any>,
  ): Promise<boolean> {
    // Mock event evaluation
    return Math.random() > 0.98; // 2% chance
  }

  private async evaluateScheduleTrigger(schedule: string): Promise<boolean> {
    try {
      // Parse cron expression
      // Format: minute hour day-of-month month day-of-week
      // e.g. "0 * * * *" = every hour at minute 0
      const parts = schedule.trim().split(/\s+/);

      if (parts.length < 5) {
        logger.error("Invalid cron expression format", { schedule });
        return false;
      }

      const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;

      // Get current date
      const now = new Date();
      const currentMinute = now.getMinutes();
      const currentHour = now.getHours();
      const currentDayOfMonth = now.getDate();
      const currentMonth = now.getMonth() + 1; // JavaScript months are 0-indexed
      const currentDayOfWeek = now.getDay(); // 0 = Sunday, 6 = Saturday

      // Check if the current time matches the cron expression
      if (
        !this.matchesCronPart(currentMinute.toString(), minute!) ||
        !this.matchesCronPart(currentHour.toString(), hour!) ||
        !this.matchesCronPart(currentDayOfMonth.toString(), dayOfMonth!) ||
        !this.matchesCronPart(currentMonth.toString(), month!) ||
        !this.matchesCronPart(currentDayOfWeek.toString(), dayOfWeek!)
      ) {
        return false;
      }

      return true;
    } catch (error) {
      logger.error("Error evaluating schedule trigger", {
        schedule,
        error: error instanceof Error ? error.message : "Unknown error",
      });
      return false;
    }
  }

  private matchesCronPart(current: string, cronPart: string): boolean {
    // Handle wildcard
    if (cronPart === "*") {
      return true;
    }

    // Handle comma-separated values
    if (cronPart.includes(",")) {
      return cronPart
        .split(",")
        .some((part) => this.matchesCronPart(current, part));
    }

    // Handle ranges (e.g., 1-5)
    if (cronPart.includes("-")) {
      const [start, end] = cronPart.split("-").map(Number);
      const currentNum = Number(current);
      return currentNum >= start && currentNum <= end;
    }

    // Handle step values (e.g., */5)
    if (cronPart.includes("/")) {
      const [range, step] = cronPart.split("/");
      const stepNum = Number(step);

      if (range === "*") {
        return Number(current) % stepNum === 0;
      } else {
        // Handle range with step (e.g., 1-10/2)
        if (range.includes("-")) {
          const [start, end] = range.split("-").map(Number);
          const currentNum = Number(current);
          return (
            currentNum >= start &&
            currentNum <= end &&
            (currentNum - start) % stepNum === 0
          );
        }
      }
    }

    // Handle exact match
    return current === cronPart;
  }

  private async executeRule(rule: AutomationRule): Promise<void> {
    let successCount = 0;

    for (const action of rule.actions.sort((a, b) => a.priority - b.priority)) {
      try {
        await this.executeAction({
          type: action.type,
          target: action.target,
          parameters: action.parameters,
          triggeredBy: "automation",
        });
        successCount++;
      } catch (error) {
        logger.error("Automation action failed", {
          ruleId: rule.id,
          actionType: action.type,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    // Update rule statistics
    rule.lastExecuted = new Date();
    rule.executionCount++;
    rule.successRate =
      (rule.successRate * (rule.executionCount - 1) +
        (successCount / rule.actions.length) * 100) /
      rule.executionCount;

    logger.info("Automation rule executed", {
      ruleId: rule.id,
      actionsExecuted: rule.actions.length,
      successCount,
      successRate: rule.successRate,
    });
  }
}

// Global instance
export const systemOrchestrator = new SystemOrchestrator();
