/**
 * WebSocket Scaling Manager
 *
 * Manages WebSocket connections at scale with load balancing,
 * tenant isolation, and performance optimization.
 */

import { logger } from "./observability";
import { getCache } from "./cache";
import type { WebSocketData } from "./websocket";
import type { ServerWebSocket } from "bun";

export interface WebSocketMetrics {
  totalConnections: number;
  connectionsByTenant: Map<string, number>;
  messagesPerSecond: number;
  averageLatency: number;
  connectionChurn: number;
  errorRate: number;
  lastUpdated: Date;
}

export interface ScalingConfig {
  maxConnectionsPerNode: number;
  maxConnectionsPerTenant: number;
  loadBalancingStrategy:
    | "round_robin"
    | "least_connections"
    | "tenant_affinity";
  autoScaleEnabled: boolean;
  metricsInterval: number;
  maxMessageQueueSize: number;
  tenantIsolationEnabled: boolean;
}

interface ConnectionPool {
  connections: Map<string, ServerWebSocket<WebSocketData>>;
  messageQueue: Array<{
    clientId: string;
    message: any;
    priority: number;
    timestamp: Date;
  }>;
  tenantConnections: Map<string, Set<string>>;
  nodeConnections: Map<string, Set<string>>;
}

export class WebSocketScalingManager {
  private metrics: WebSocketMetrics;
  private config: ScalingConfig;
  private connectionPool: ConnectionPool;
  private cache = getCache();
  private metricsTimer: NodeJS.Timeout | null = null;
  private messageProcessor: NodeJS.Timeout | null = null;
  private currentNodeId: string;
  private connectionThrottler: Map<string, number[]> = new Map();

  constructor(config?: Partial<ScalingConfig>) {
    this.currentNodeId = `node-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    this.config = {
      maxConnectionsPerNode: config?.maxConnectionsPerNode || 10000,
      maxConnectionsPerTenant: config?.maxConnectionsPerTenant || 1000,
      loadBalancingStrategy:
        config?.loadBalancingStrategy || "least_connections",
      autoScaleEnabled: config?.autoScaleEnabled ?? true,
      metricsInterval: config?.metricsInterval || 30000,
      maxMessageQueueSize: config?.maxMessageQueueSize || 10000,
      tenantIsolationEnabled: config?.tenantIsolationEnabled ?? true,
      ...config,
    };

    this.metrics = {
      totalConnections: 0,
      connectionsByTenant: new Map(),
      messagesPerSecond: 0,
      averageLatency: 0,
      connectionChurn: 0,
      errorRate: 0,
      lastUpdated: new Date(),
    };

    this.connectionPool = {
      connections: new Map(),
      messageQueue: [],
      tenantConnections: new Map(),
      nodeConnections: new Map(),
    };

    this.initialize();
  }

  private initialize(): void {
    this.startMetricsCollection();
    this.startMessageProcessor();

    logger.info("WebSocket scaling manager initialized", {
      nodeId: this.currentNodeId,
      config: this.config,
    });
  }

  canAcceptConnection(
    tenantId?: string,
    clientIp?: string,
  ): {
    allowed: boolean;
    reason?: string;
  } {
    if (this.metrics.totalConnections >= this.config.maxConnectionsPerNode) {
      return { allowed: false, reason: "Node at maximum capacity" };
    }

    if (tenantId && this.config.tenantIsolationEnabled) {
      const tenantConnections =
        this.metrics.connectionsByTenant.get(tenantId) || 0;
      if (tenantConnections >= this.config.maxConnectionsPerTenant) {
        return { allowed: false, reason: "Tenant at maximum connection limit" };
      }
    }

    return { allowed: true };
  }

  registerConnection(
    clientId: string,
    connection: ServerWebSocket<WebSocketData>,
    tenantId?: string,
  ): boolean {
    const canAccept = this.canAcceptConnection(tenantId);
    if (!canAccept.allowed) {
      logger.warn("Connection rejected", {
        clientId,
        tenantId,
        reason: canAccept.reason,
      });
      return false;
    }

    this.connectionPool.connections.set(clientId, connection);

    if (tenantId) {
      if (!this.connectionPool.tenantConnections.has(tenantId)) {
        this.connectionPool.tenantConnections.set(tenantId, new Set());
      }
      this.connectionPool.tenantConnections.get(tenantId)!.add(clientId);
    }

    if (!this.connectionPool.nodeConnections.has(this.currentNodeId)) {
      this.connectionPool.nodeConnections.set(this.currentNodeId, new Set());
    }
    this.connectionPool.nodeConnections.get(this.currentNodeId)!.add(clientId);

    this.updateConnectionMetrics();
    return true;
  }

  unregisterConnection(clientId: string, tenantId?: string): void {
    this.connectionPool.connections.delete(clientId);

    if (tenantId && this.connectionPool.tenantConnections.has(tenantId)) {
      this.connectionPool.tenantConnections.get(tenantId)!.delete(clientId);
      if (this.connectionPool.tenantConnections.get(tenantId)!.size === 0) {
        this.connectionPool.tenantConnections.delete(tenantId);
      }
    }

    this.connectionPool.nodeConnections
      .get(this.currentNodeId)
      ?.delete(clientId);
    this.updateConnectionMetrics();
  }

  async sendMessage(
    clientId: string,
    message: any,
    priority: number = 1,
  ): Promise<boolean> {
    if (this.connectionPool.connections.has(clientId)) {
      return this.sendDirectMessage(clientId, message);
    }

    if (
      this.connectionPool.messageQueue.length < this.config.maxMessageQueueSize
    ) {
      this.connectionPool.messageQueue.push({
        clientId,
        message,
        priority,
        timestamp: new Date(),
      });

      this.connectionPool.messageQueue.sort((a, b) => b.priority - a.priority);
      return true;
    }

    return false;
  }

  async broadcastToTenant(tenantId: string, message: any): Promise<number> {
    const tenantConnections =
      this.connectionPool.tenantConnections.get(tenantId);
    if (!tenantConnections) return 0;

    let sentCount = 0;
    const promises: Promise<boolean>[] = [];

    for (const clientId of tenantConnections) {
      promises.push(this.sendDirectMessage(clientId, message));
    }

    const results = await Promise.all(promises);
    sentCount = results.filter((success) => success).length;

    return sentCount;
  }

  getScalingRecommendations(): {
    currentLoad: number;
    recommendations: string[];
    suggestedActions: Array<{
      action: "scale_up" | "scale_down" | "optimize";
      priority: "low" | "medium" | "high";
      description: string;
    }>;
  } {
    const currentLoad =
      this.metrics.totalConnections / this.config.maxConnectionsPerNode;
    const recommendations: string[] = [];
    const suggestedActions: Array<{
      action: "scale_up" | "scale_down" | "optimize";
      priority: "low" | "medium" | "high";
      description: string;
    }> = [];

    if (currentLoad > 0.8) {
      recommendations.push(
        "High connection load detected - consider scaling up",
      );
      suggestedActions.push({
        action: "scale_up",
        priority: "high",
        description: "Add additional WebSocket nodes to handle increased load",
      });
    }

    if (currentLoad < 0.3) {
      recommendations.push("Low connection load - consider scaling down");
      suggestedActions.push({
        action: "scale_down",
        priority: "low",
        description: "Remove underutilized nodes to reduce costs",
      });
    }

    if (
      this.connectionPool.messageQueue.length >
      this.config.maxMessageQueueSize * 0.7
    ) {
      recommendations.push(
        "Message queue filling up - optimize message processing",
      );
      suggestedActions.push({
        action: "optimize",
        priority: "medium",
        description: "Increase message processing capacity",
      });
    }

    return { currentLoad, recommendations, suggestedActions };
  }

  getMetrics(): WebSocketMetrics & {
    connectionPool: {
      totalConnections: number;
      queuedMessages: number;
      tenantsActive: number;
    };
  } {
    return {
      ...this.metrics,
      connectionPool: {
        totalConnections: this.connectionPool.connections.size,
        queuedMessages: this.connectionPool.messageQueue.length,
        tenantsActive: this.connectionPool.tenantConnections.size,
      },
    };
  }

  private async sendDirectMessage(
    clientId: string,
    message: any,
  ): Promise<boolean> {
    const connection = this.connectionPool.connections.get(clientId);
    if (!connection) return false;

    try {
      connection.send(JSON.stringify(message));
      return true;
    } catch (error) {
      logger.error("Failed to send WebSocket message", {
        clientId,
        error: error instanceof Error ? error.message : "Unknown error",
      });

      this.unregisterConnection(clientId);
      return false;
    }
  }

  private updateConnectionMetrics(): void {
    this.metrics.totalConnections = this.connectionPool.connections.size;
    this.metrics.connectionsByTenant.clear();

    for (const [tenantId, connections] of this.connectionPool
      .tenantConnections) {
      this.metrics.connectionsByTenant.set(tenantId, connections.size);
    }

    this.metrics.lastUpdated = new Date();
  }

  private startMetricsCollection(): void {
    this.metricsTimer = setInterval(() => {
      this.collectMetrics();
    }, this.config.metricsInterval);
  }

  private startMessageProcessor(): void {
    this.messageProcessor = setInterval(() => {
      this.processMessageQueue();
    }, 1000);
  }

  private async processMessageQueue(): Promise<void> {
    const batchSize = 100;
    const messages = this.connectionPool.messageQueue.splice(0, batchSize);

    for (const queuedMessage of messages) {
      const age = Date.now() - queuedMessage.timestamp.getTime();
      if (age > 30000) continue; // Skip old messages

      await this.sendMessage(queuedMessage.clientId, queuedMessage.message);
    }
  }

  private collectMetrics(): void {
    this.metrics.lastUpdated = new Date();
    this.cache.set("websocket_scaling_metrics", this.metrics, 60);
  }

  cleanup(): void {
    if (this.metricsTimer) clearInterval(this.metricsTimer);
    if (this.messageProcessor) clearInterval(this.messageProcessor);
    logger.info("WebSocket scaling manager cleaned up");
  }
}

export const webSocketScalingManager = new WebSocketScalingManager();
