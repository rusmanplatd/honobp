/**
 * Database Connection Pool Manager
 *
 * Manages database connection pools with intelligent monitoring,
 * optimization, and auto-scaling capabilities.
 */

import { logger } from "./observability";
import { getCache } from "./cache";
import { env } from "../config/env";

export interface ConnectionMetrics {
  activeConnections: number;
  idleConnections: number;
  totalConnections: number;
  waitingCount: number;
  maxConnections: number;
  minConnections: number;
  avgConnectionTime: number;
  slowConnections: number;
  failedConnections: number;
  connectionUtilization: number;
  poolHealth: "healthy" | "warning" | "critical";
  lastHealthCheck: Date;
}

export interface ConnectionConfig {
  maxConnections: number;
  minConnections: number;
  connectionTimeout: number;
  idleTimeout: number;
  maxLifetime: number;
  healthCheckInterval: number;
  slowConnectionThreshold: number;
  autoScaleEnabled: boolean;
  circuitBreakerEnabled: boolean;
}

interface CircuitBreakerState {
  isOpen: boolean;
  failures: number;
  threshold: number;
  timeout: number;
  lastFailure: Date;
  nextRetry: Date;
}

interface ConnectionHealth {
  latency: number;
  successful: boolean;
  timestamp: Date;
  error?: string;
}

export class ConnectionPoolManager {
  private metrics: ConnectionMetrics;
  private config: ConnectionConfig;
  private circuitBreaker: CircuitBreakerState;
  private healthHistory: ConnectionHealth[] = [];
  private cache = getCache();
  private healthCheckTimer: NodeJS.Timeout | null = null;
  private metricsTimer: NodeJS.Timeout | null = null;
  private connectionTimes: number[] = [];
  private slowConnections = new Set<string>();
  private poolInstances = new Map<string, any>();

  constructor(config?: Partial<ConnectionConfig>) {
    this.config = {
      maxConnections:
        config?.maxConnections || env.DATABASE_MAX_POOL_SIZE || 20,
      minConnections: config?.minConnections || env.DATABASE_MIN_POOL_SIZE || 2,
      connectionTimeout:
        config?.connectionTimeout || env.DATABASE_TIMEOUT || 30000,
      idleTimeout: config?.idleTimeout || env.DATABASE_IDLE_TIMEOUT || 600000,
      maxLifetime: config?.maxLifetime || 3600000, // 1 hour
      healthCheckInterval: config?.healthCheckInterval || 30000, // 30 seconds
      slowConnectionThreshold: config?.slowConnectionThreshold || 5000, // 5 seconds
      autoScaleEnabled: config?.autoScaleEnabled ?? true,
      circuitBreakerEnabled: config?.circuitBreakerEnabled ?? true,
      ...config,
    };

    this.metrics = {
      activeConnections: 0,
      idleConnections: 0,
      totalConnections: 0,
      waitingCount: 0,
      maxConnections: this.config.maxConnections,
      minConnections: this.config.minConnections,
      avgConnectionTime: 0,
      slowConnections: 0,
      failedConnections: 0,
      connectionUtilization: 0,
      poolHealth: "healthy",
      lastHealthCheck: new Date(),
    };

    this.circuitBreaker = {
      isOpen: false,
      failures: 0,
      threshold: 5, // Open after 5 failures
      timeout: 60000, // 1 minute
      lastFailure: new Date(0),
      nextRetry: new Date(0),
    };

    this.initialize();
  }

  /**
   * Initialize the connection pool manager
   */
  private initialize(): void {
    this.startHealthChecks();
    this.startMetricsCollection();
    this.startAutoScaling();

    logger.info("Connection pool manager initialized", {
      config: this.config,
      metrics: this.metrics,
    });
  }

  /**
   * Get current connection metrics
   */
  getMetrics(): ConnectionMetrics {
    return { ...this.metrics };
  }

  /**
   * Get connection pool health status
   */
  getHealthStatus(): {
    isHealthy: boolean;
    metrics: ConnectionMetrics;
    circuitBreaker: CircuitBreakerState;
    recommendations: string[];
    healthHistory: ConnectionHealth[];
  } {
    const recommendations = this.generateRecommendations();

    return {
      isHealthy:
        this.metrics.poolHealth === "healthy" && !this.circuitBreaker.isOpen,
      metrics: this.metrics,
      circuitBreaker: this.circuitBreaker,
      recommendations,
      healthHistory: this.healthHistory.slice(-20), // Last 20 health checks
    };
  }

  /**
   * Record connection attempt metrics
   */
  recordConnectionAttempt(
    duration: number,
    successful: boolean,
    error?: Error,
  ): void {
    const health: ConnectionHealth = {
      latency: duration,
      successful,
      timestamp: new Date(),
      error: error?.message,
    };

    this.healthHistory.push(health);

    // Keep only last 100 health records
    if (this.healthHistory.length > 100) {
      this.healthHistory.shift();
    }

    // Update connection time metrics
    if (successful) {
      this.connectionTimes.push(duration);
      if (this.connectionTimes.length > 100) {
        this.connectionTimes.shift();
      }

      // Calculate average connection time
      this.metrics.avgConnectionTime =
        this.connectionTimes.reduce((sum, time) => sum + time, 0) /
        this.connectionTimes.length;

      // Track slow connections
      if (duration > this.config.slowConnectionThreshold) {
        this.metrics.slowConnections++;
      }

      // Reset circuit breaker on successful connection
      this.resetCircuitBreaker();
    } else {
      this.metrics.failedConnections++;
      this.recordCircuitBreakerFailure();
    }

    // Update connection utilization
    this.updateConnectionUtilization();
  }

  /**
   * Optimize connection pool settings
   */
  async optimizePool(): Promise<{
    currentConfig: ConnectionConfig;
    optimizedConfig: Partial<ConnectionConfig>;
    recommendations: string[];
    estimatedImprovement: string;
  }> {
    const utilization = this.metrics.connectionUtilization;
    const avgConnectionTime = this.metrics.avgConnectionTime;
    const failureRate = this.calculateFailureRate();

    const optimizedConfig: Partial<ConnectionConfig> = {};
    const recommendations: string[] = [];

    // Optimize max connections based on utilization
    if (utilization > 0.85) {
      const newMax = Math.min(this.config.maxConnections * 1.5, 50);
      optimizedConfig.maxConnections = newMax;
      recommendations.push(
        `Increase max connections to ${newMax} due to high utilization (${(utilization * 100).toFixed(1)}%)`,
      );
    } else if (utilization < 0.3 && this.config.maxConnections > 10) {
      const newMax = Math.max(this.config.maxConnections * 0.8, 10);
      optimizedConfig.maxConnections = newMax;
      recommendations.push(
        `Decrease max connections to ${newMax} due to low utilization (${(utilization * 100).toFixed(1)}%)`,
      );
    }

    // Optimize connection timeout based on average connection time
    if (avgConnectionTime > this.config.connectionTimeout * 0.8) {
      const newTimeout = Math.min(avgConnectionTime * 2, 60000);
      optimizedConfig.connectionTimeout = newTimeout;
      recommendations.push(
        `Increase connection timeout to ${newTimeout}ms based on observed connection times`,
      );
    }

    // Optimize idle timeout based on connection patterns
    const recentConnections = this.healthHistory.slice(-20);
    const avgTimeBetweenConnections =
      this.calculateAvgTimeBetweenConnections(recentConnections);

    if (avgTimeBetweenConnections > this.config.idleTimeout) {
      const newIdleTimeout = Math.max(avgTimeBetweenConnections * 1.2, 300000); // Min 5 minutes
      optimizedConfig.idleTimeout = newIdleTimeout;
      recommendations.push(
        `Increase idle timeout to ${newIdleTimeout}ms based on connection patterns`,
      );
    }

    // Optimize circuit breaker settings based on failure rate
    if (failureRate > 0.1) {
      recommendations.push(
        "High failure rate detected. Consider investigating network or database issues.",
      );
    }

    // Estimate improvement
    let estimatedImprovement = "No significant improvement expected";
    if (recommendations.length > 0) {
      if (utilization > 0.85) {
        estimatedImprovement =
          "Expected 15-25% reduction in connection wait times";
      } else if (utilization < 0.3) {
        estimatedImprovement = "Expected 10-20% reduction in resource usage";
      } else {
        estimatedImprovement =
          "Expected 5-15% improvement in connection stability";
      }
    }

    return {
      currentConfig: this.config,
      optimizedConfig,
      recommendations,
      estimatedImprovement,
    };
  }

  /**
   * Create optimized connection with monitoring
   */
  async createOptimizedConnection(poolName: string = "default"): Promise<any> {
    const startTime = Date.now();

    // Check circuit breaker
    if (this.config.circuitBreakerEnabled && this.isCircuitBreakerOpen()) {
      throw new Error(
        "Circuit breaker is open - connection requests are blocked",
      );
    }

    try {
      // Increment waiting count
      this.metrics.waitingCount++;

      // Create connection (this would integrate with your specific database driver)
      const connection = await this.createConnection(poolName);

      const duration = Date.now() - startTime;
      this.recordConnectionAttempt(duration, true);

      // Update active connections
      this.metrics.activeConnections++;
      this.metrics.totalConnections++;
      this.metrics.waitingCount--;

      return connection;
    } catch (error) {
      const duration = Date.now() - startTime;
      this.recordConnectionAttempt(duration, false, error as Error);
      this.metrics.waitingCount--;

      throw error;
    }
  }

  /**
   * Release connection back to pool
   */
  releaseConnection(connection: any): void {
    // This would integrate with your specific database driver
    this.metrics.activeConnections = Math.max(
      0,
      this.metrics.activeConnections - 1,
    );
    this.metrics.idleConnections++;

    this.updateConnectionUtilization();
  }

  /**
   * Scale connection pool based on demand
   */
  private async autoScalePool(): Promise<void> {
    if (!this.config.autoScaleEnabled) return;

    const utilization = this.metrics.connectionUtilization;
    const waitingCount = this.metrics.waitingCount;

    // Scale up if utilization is high or connections are waiting
    if (
      (utilization > 0.8 || waitingCount > 5) &&
      this.metrics.maxConnections < 50
    ) {
      const newMax = Math.min(this.metrics.maxConnections + 5, 50);
      this.config.maxConnections = newMax;
      this.metrics.maxConnections = newMax;

      logger.info("Auto-scaling pool up", {
        oldMax: this.metrics.maxConnections - 5,
        newMax,
        utilization,
        waitingCount,
      });
    }

    // Scale down if utilization is consistently low
    else if (
      utilization < 0.3 &&
      this.metrics.maxConnections > this.config.minConnections + 5
    ) {
      const recentUtilization = this.calculateRecentUtilization();
      if (recentUtilization < 0.4) {
        // Confirm low utilization over time
        const newMax = Math.max(
          this.metrics.maxConnections - 3,
          this.config.minConnections,
        );
        this.config.maxConnections = newMax;
        this.metrics.maxConnections = newMax;

        logger.info("Auto-scaling pool down", {
          oldMax: this.metrics.maxConnections + 3,
          newMax,
          utilization: recentUtilization,
        });
      }
    }
  }

  /**
   * Start health checks
   */
  private startHealthChecks(): void {
    this.healthCheckTimer = setInterval(async () => {
      await this.performHealthCheck();
    }, this.config.healthCheckInterval);
  }

  /**
   * Perform health check
   */
  private async performHealthCheck(): Promise<void> {
    try {
      const startTime = Date.now();

      // This would perform an actual health check query
      await this.executeHealthCheckQuery();

      const duration = Date.now() - startTime;
      this.recordConnectionAttempt(duration, true);

      // Update pool health based on metrics
      this.updatePoolHealth();

      this.metrics.lastHealthCheck = new Date();
    } catch (error) {
      logger.error("Health check failed", {
        error: error instanceof Error ? error.message : "Unknown error",
      });

      this.recordConnectionAttempt(0, false, error as Error);
      this.metrics.poolHealth = "critical";
    }
  }

  /**
   * Start metrics collection
   */
  private startMetricsCollection(): void {
    this.metricsTimer = setInterval(() => {
      this.collectMetrics();
    }, 10000); // Every 10 seconds
  }

  /**
   * Start auto-scaling monitoring
   */
  private startAutoScaling(): void {
    setInterval(() => {
      this.autoScalePool();
    }, 60000); // Every minute
  }

  /**
   * Update pool health status
   */
  private updatePoolHealth(): void {
    const utilization = this.metrics.connectionUtilization;
    const failureRate = this.calculateFailureRate();
    const avgLatency = this.calculateAverageLatency();

    if (failureRate > 0.2 || avgLatency > 10000 || utilization > 0.95) {
      this.metrics.poolHealth = "critical";
    } else if (failureRate > 0.1 || avgLatency > 5000 || utilization > 0.85) {
      this.metrics.poolHealth = "warning";
    } else {
      this.metrics.poolHealth = "healthy";
    }
  }

  /**
   * Generate optimization recommendations
   */
  private generateRecommendations(): string[] {
    const recommendations: string[] = [];
    const utilization = this.metrics.connectionUtilization;
    const failureRate = this.calculateFailureRate();
    const avgLatency = this.calculateAverageLatency();

    if (utilization > 0.85) {
      recommendations.push(
        "Consider increasing max connections - high utilization detected",
      );
    }

    if (utilization < 0.3 && this.config.maxConnections > 10) {
      recommendations.push(
        "Consider decreasing max connections - low utilization detected",
      );
    }

    if (failureRate > 0.1) {
      recommendations.push(
        "High failure rate detected - investigate network or database issues",
      );
    }

    if (avgLatency > 5000) {
      recommendations.push(
        "High connection latency - consider increasing connection timeout",
      );
    }

    if (this.metrics.waitingCount > 0) {
      recommendations.push(
        "Connections are waiting - consider optimizing queries or increasing pool size",
      );
    }

    if (this.metrics.slowConnections > 10) {
      recommendations.push(
        "Many slow connections detected - investigate database performance",
      );
    }

    return recommendations;
  }

  // Circuit breaker methods
  private isCircuitBreakerOpen(): boolean {
    if (!this.circuitBreaker.isOpen) return false;

    // Check if it's time to retry
    if (Date.now() > this.circuitBreaker.nextRetry.getTime()) {
      logger.info("Circuit breaker attempting half-open state");
      return false; // Allow one request to test
    }

    return true;
  }

  private recordCircuitBreakerFailure(): void {
    if (!this.config.circuitBreakerEnabled) return;

    this.circuitBreaker.failures++;
    this.circuitBreaker.lastFailure = new Date();

    if (this.circuitBreaker.failures >= this.circuitBreaker.threshold) {
      this.circuitBreaker.isOpen = true;
      this.circuitBreaker.nextRetry = new Date(
        Date.now() + this.circuitBreaker.timeout,
      );

      logger.warn("Circuit breaker opened due to repeated failures", {
        failures: this.circuitBreaker.failures,
        nextRetry: this.circuitBreaker.nextRetry,
      });
    }
  }

  private resetCircuitBreaker(): void {
    if (this.circuitBreaker.isOpen || this.circuitBreaker.failures > 0) {
      this.circuitBreaker.isOpen = false;
      this.circuitBreaker.failures = 0;

      logger.info("Circuit breaker reset after successful connection");
    }
  }

  // Utility methods
  private updateConnectionUtilization(): void {
    const totalPossible = this.metrics.maxConnections;
    const inUse = this.metrics.activeConnections;
    this.metrics.connectionUtilization =
      totalPossible > 0 ? inUse / totalPossible : 0;
  }

  private calculateFailureRate(): number {
    const recentHealth = this.healthHistory.slice(-20);
    if (recentHealth.length === 0) return 0;

    const failures = recentHealth.filter((h) => !h.successful).length;
    return failures / recentHealth.length;
  }

  private calculateAverageLatency(): number {
    const recentHealth = this.healthHistory.slice(-10);
    if (recentHealth.length === 0) return 0;

    const totalLatency = recentHealth.reduce((sum, h) => sum + h.latency, 0);
    return totalLatency / recentHealth.length;
  }

  private calculateRecentUtilization(): number {
    // This would calculate utilization over the last few minutes
    // For now, return current utilization
    return this.metrics.connectionUtilization;
  }

  private calculateAvgTimeBetweenConnections(
    connections: ConnectionHealth[],
  ): number {
    if (connections.length < 2) return 0;

    let totalTime = 0;
    for (let i = 1; i < connections.length; i++) {
      totalTime +=
        connections[i].timestamp.getTime() -
        connections[i - 1].timestamp.getTime();
    }

    return totalTime / (connections.length - 1);
  }

  private async collectMetrics(): void {
    // This would collect actual metrics from your database driver
    // For now, simulate some metrics collection

    // Cache metrics for external access
    await this.cache.set("connection_pool_metrics", this.metrics, 30);
  }

  private async createConnection(poolName: string): Promise<any> {
    // This would integrate with your specific database driver
    // Return a mock connection for now
    return { poolName, createdAt: new Date() };
  }

  private async executeHealthCheckQuery(): Promise<void> {
    // This would execute a simple health check query
    // For now, simulate a successful query
    await new Promise((resolve) => setTimeout(resolve, Math.random() * 100));
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer);
    }
    if (this.metricsTimer) {
      clearInterval(this.metricsTimer);
    }

    logger.info("Connection pool manager cleaned up");
  }
}

// Global instance
export const connectionPoolManager = new ConnectionPoolManager();
