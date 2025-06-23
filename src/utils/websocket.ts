import { logger } from './observability';
import { verifyToken, generateToken } from './jwt';
import type { JWTPayload } from 'jose';
import type { ServerWebSocket } from "bun";
import { env } from '../config/env';

// Define the WebSocket data type
export interface WebSocketData {
  userId: string;
  tenantId?: number;
  clientId: string;
  token: string;
  permissions?: string[];
  deviceId?: string;
  reconnectAttempts?: number;
  lastTokenRefresh?: number;
}

interface WebSocketClient {
  userId: string;
  tenantId?: string;
  socket: ServerWebSocket<WebSocketData>;
  lastActivity: Date;
  deviceId?: string;
  permissions?: string[];
  reconnectAttempts?: number;
  lastTokenRefresh?: number;
  connectionQuality?: {
    latency: number[];
    disconnections: number;
    lastLatencyCheck?: number;
    avgLatency?: number;
  };
}

interface TokenPayload extends JWTPayload {
  id: string;
  tenantId?: string;
  permissions?: string[];
}

// Message types
export enum WebSocketMessageType {
  PING = 'ping',
  PONG = 'pong',
  CONNECTION = 'connection',
  NOTIFICATION = 'notification',
  READ = 'read',
  ERROR = 'error',
  RECONNECT = 'reconnect',
  AUTH_REFRESH = 'auth_refresh',
  TOKEN_REFRESH = 'token_refresh',
  CONNECTION_STATUS = 'connection_status',
}

// Websocket response interface
interface WebSocketResponse {
  type: WebSocketMessageType;
  data?: any;
  message?: string;
  error?: string;
  timestamp?: string;
}

// Connection status enum
export enum ConnectionStatus {
  CONNECTED = 'connected',
  DISCONNECTED = 'disconnected',
  RECONNECTING = 'reconnecting',
}

class WebSocketManager {
  private clients: Map<string, WebSocketClient> = new Map();
  private heartbeatInterval: Timer | null = null;
  private readonly staleThreshold = 5 * 60 * 1000; // 5 minutes
  private readonly heartbeatInterval_ms = 30000; // 30 seconds
  private readonly tokenRefreshThreshold = 10 * 60 * 1000; // 10 minutes before expiration
  private readonly maxReconnectAttempts = 6;
  private readonly reconnectBackoff = [1000, 2000, 4000, 8000, 16000, 32000]; // Exponential backoff times in ms

  constructor() {
    // Set up heartbeat to detect disconnected clients
    this.heartbeatInterval = setInterval(() => {
      this.checkConnections();
    }, this.heartbeatInterval_ms);

    // Start connection quality monitoring
    this.startConnectionQualityMonitoring();

    logger.info('WebSocket manager initialized');
  }

  /**
   * Handle new WebSocket connections
   */
  async handleConnection(ws: ServerWebSocket<any>): Promise<void> {
    try {
      // Extract token from the data (set during upgrade)
      const token = ws.data?.token as string;

      if (!token) {
        logger.warn('WebSocket connection attempt without token');
        ws.close(1008, 'Authentication required');
        return;
      }

      // Verify token
      const payload = await verifyToken(token) as TokenPayload;
      
      if (!payload || !payload.id) {
        throw new Error('Invalid token payload');
      }
      
      const userId = payload.id;
      const tenantId = payload.tenantId;
      const permissions = payload.permissions || [];

      // Check for device ID in the connection URL
      const deviceId = ws.data?.deviceId || `device-${Date.now()}`;
      
      // Check for reconnection attempt
      const isReconnect = ws.data?.reconnect === 'true';
      const reconnectAttempts = isReconnect ? (ws.data?.reconnectAttempts || 0) + 1 : 0;

      // Generate a unique client ID
      const clientId = `${userId}-${deviceId}-${Date.now()}`;

      // Set data on the WebSocket
      ws.data = {
        userId,
        tenantId,
        clientId,
        token,
        permissions,
        deviceId,
        reconnectAttempts,
        lastTokenRefresh: Date.now()
      };

      // Store client information
      this.clients.set(clientId, {
        userId,
        tenantId,
        socket: ws as ServerWebSocket<WebSocketData>,
        lastActivity: new Date(),
        deviceId,
        permissions,
        reconnectAttempts,
        lastTokenRefresh: Date.now()
      });

      logger.info('WebSocket client connected', { 
        userId, 
        clientId, 
        deviceId,
        isReconnect,
        reconnectAttempts
      });

      // Send welcome message
      this.sendToClient(clientId, {
        type: WebSocketMessageType.CONNECTION,
        message: isReconnect ? 'Reconnected to notification service' : 'Connected to notification service',
        data: {
          status: ConnectionStatus.CONNECTED,
          clientId,
          reconnected: isReconnect,
          reconnectAttempts
        },
        timestamp: new Date().toISOString()
      });
      
      // Check if token needs refreshing soon
      this.checkTokenRefresh(clientId, token);
    } catch (error) {
      logger.error('WebSocket authentication error', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      ws.close(1008, 'Authentication failed');
    }
  }

  /**
   * Handle incoming WebSocket messages
   */
  handleMessage(ws: ServerWebSocket<any>, message: string | Buffer): void {
    const clientId = ws.data?.clientId;
    if (!clientId) {
      ws.close(1008, 'Invalid client');
      return;
    }

    const client = this.clients.get(clientId);
    if (!client) {
      ws.close(1008, 'Client not found');
      return;
    }

    // Update last activity time
    client.lastActivity = new Date();

    try {
      const data = typeof message === 'string' ? JSON.parse(message) : JSON.parse(message.toString());

      // Handle different message types
      switch (data.type) {
        case WebSocketMessageType.PING:
          this.sendToClient(clientId, { 
            type: WebSocketMessageType.PONG,
            timestamp: new Date().toISOString()
          });
          break;
          
        case WebSocketMessageType.PONG:
          // Calculate latency if this is a response to our ping
          if (data.data?.timestamp && client.connectionQuality?.lastLatencyCheck) {
            const latency = Date.now() - data.data.timestamp;
            this.updateConnectionQuality(clientId, latency);
          }
          break;
          
        case WebSocketMessageType.READ:
          if (!data.notificationId) {
            this.sendToClient(clientId, {
              type: WebSocketMessageType.ERROR,
              error: 'Missing notificationId',
              timestamp: new Date().toISOString()
            });
            return;
          }
          
          // Handle notification read acknowledgment
          logger.info('Notification read', { 
            userId: client.userId, 
            notificationId: data.notificationId 
          });
          break;
          
        case WebSocketMessageType.AUTH_REFRESH:
          // Handle token refresh
          this.handleTokenRefresh(clientId, data.token);
          break;
          
        case WebSocketMessageType.RECONNECT:
          // Handle reconnection request
          this.handleReconnectRequest(clientId, data);
          break;
          
        case WebSocketMessageType.CONNECTION_STATUS:
          // Send current connection status
          this.sendConnectionStatus(clientId);
          break;
          
        default:
          logger.debug('Unknown message type', { type: data.type });
          this.sendToClient(clientId, {
            type: WebSocketMessageType.ERROR,
            error: 'Unknown message type',
            timestamp: new Date().toISOString()
          });
      }
    } catch (error) {
      logger.error('Error processing WebSocket message', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        clientId,
      });
      
      this.sendToClient(clientId, {
        type: WebSocketMessageType.ERROR,
        error: 'Failed to process message',
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Handle WebSocket connection close
   */
  handleDisconnection(ws: ServerWebSocket<any>): void {
    const clientId = ws.data?.clientId;
    
    if (!clientId) {
      return;
    }
    
    const client = this.clients.get(clientId);
    
    if (client) {
      // Track disconnection for connection quality metrics
      if (client.connectionQuality) {
        client.connectionQuality.disconnections += 1;
      }
      
      // Log the disconnection
      logger.info('WebSocket client disconnected', { 
        userId: client.userId, 
        clientId,
        reconnectAttempts: client.reconnectAttempts || 0
      });
      
      // Keep the client in the map for a short period to allow for reconnection
      setTimeout(() => {
        // If the client hasn't reconnected, remove it
        const currentClient = this.clients.get(clientId);
        if (currentClient && currentClient.socket === ws) {
          this.clients.delete(clientId);
          logger.info('WebSocket client removed after timeout', { clientId });
        }
      }, 60000); // 1 minute timeout for reconnection
    }
  }

  /**
   * Handle WebSocket drain event
   */
  handleDrain(ws: ServerWebSocket<any>): void {
    // This is called when the WebSocket's internal buffer is full
    const clientId = ws.data?.clientId;
    if (!clientId) return;

    logger.debug('WebSocket drain event', { clientId });
  }

  /**
   * Handle token refresh
   */
  private async handleTokenRefresh(clientId: string, newToken: string): Promise<void> {
    const client = this.clients.get(clientId);
    if (!client) return;

    try {
      // Verify the new token
      const payload = await verifyToken(newToken) as TokenPayload;
      
      if (!payload || !payload.id || payload.id !== client.userId) {
        throw new Error('Invalid token payload');
      }
      
      // Update the token
      client.socket.data.token = newToken;
      client.socket.data.lastTokenRefresh = Date.now();
      client.lastTokenRefresh = Date.now();
      
      logger.info('WebSocket token refreshed', { 
        userId: client.userId, 
        clientId 
      });
      
      // Send confirmation
      this.sendToClient(clientId, {
        type: WebSocketMessageType.TOKEN_REFRESH,
        message: 'Token refreshed successfully',
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      logger.error('WebSocket token refresh failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: client.userId,
        clientId
      });
      
      this.sendToClient(clientId, {
        type: WebSocketMessageType.ERROR,
        error: 'Token refresh failed',
        timestamp: new Date().toISOString()
      });
      
      // Close the connection if token is invalid
      client.socket.close(1008, 'Invalid token');
    }
  }
  
  /**
   * Check if token needs refreshing and send a refresh request
   */
  private async checkTokenRefresh(clientId: string, token: string): Promise<void> {
    const client = this.clients.get(clientId);
    if (!client) return;
    
    try {
      // Verify token to check expiration
      const payload = await verifyToken(token) as TokenPayload;
      
      // Check if token will expire soon
      const exp = payload.exp || 0;
      const now = Math.floor(Date.now() / 1000);
      const timeUntilExpiration = exp - now;
      
      // If token expires soon, generate a new one and send it to the client
      if (timeUntilExpiration < this.tokenRefreshThreshold / 1000) {
        // Generate a new token
        const newToken = await generateToken(
          client.userId,
          'user@example.com', // We don't have email here, using placeholder
          {
            tenantId: client.tenantId,
            permissions: client.permissions || []
          }
        );
        
        // Send the new token to the client
        this.sendToClient(clientId, {
          type: WebSocketMessageType.TOKEN_REFRESH,
          data: { token: newToken },
          message: 'Token refreshed',
          timestamp: new Date().toISOString()
        });
        
        // Update the token in the client data
        client.socket.data.token = newToken;
        client.socket.data.lastTokenRefresh = Date.now();
        client.lastTokenRefresh = Date.now();
        
        logger.info('WebSocket token auto-refreshed', { 
          userId: client.userId, 
          clientId 
        });
      }
    } catch (error) {
      logger.error('WebSocket token check failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: client.userId,
        clientId
      });
    }
  }
  
  /**
   * Handle reconnection request
   */
  private handleReconnectRequest(clientId: string, data: any): void {
    const client = this.clients.get(clientId);
    if (!client) return;
    
    // Update reconnection attempts
    const reconnectAttempts = (client.reconnectAttempts || 0) + 1;
    client.reconnectAttempts = reconnectAttempts;
    client.socket.data.reconnectAttempts = reconnectAttempts;
    
    // Check if max reconnection attempts reached
    if (reconnectAttempts >= this.maxReconnectAttempts) {
      this.sendToClient(clientId, {
        type: WebSocketMessageType.ERROR,
        error: 'Max reconnection attempts reached',
        data: { maxAttempts: this.maxReconnectAttempts },
        timestamp: new Date().toISOString()
      });
      
      // Close the connection
      client.socket.close(1008, 'Max reconnection attempts reached');
      return;
    }
    
    // Send reconnection status
    this.sendToClient(clientId, {
      type: WebSocketMessageType.RECONNECT,
      message: 'Reconnection successful',
      data: {
        status: ConnectionStatus.CONNECTED,
        reconnectAttempts,
        maxAttempts: this.maxReconnectAttempts
      },
      timestamp: new Date().toISOString()
    });
    
    logger.info('WebSocket client reconnected', { 
      userId: client.userId, 
      clientId,
      reconnectAttempts
    });
  }
  
  /**
   * Send connection status to client
   */
  private sendConnectionStatus(clientId: string): void {
    const client = this.clients.get(clientId);
    if (!client) return;
    
    this.sendToClient(clientId, {
      type: WebSocketMessageType.CONNECTION_STATUS,
      data: {
        status: ConnectionStatus.CONNECTED,
        reconnectAttempts: client.reconnectAttempts || 0,
        maxAttempts: this.maxReconnectAttempts,
        lastActivity: client.lastActivity.toISOString(),
      },
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Check for stale connections
   */
  private checkConnections(): void {
    const now = new Date();
    let staleCount = 0;
    
    for (const [clientId, client] of this.clients.entries()) {
      // Check if connection is stale
      const timeSinceLastActivity = now.getTime() - client.lastActivity.getTime();
      
      if (timeSinceLastActivity > this.staleThreshold) {
        logger.info('Closing stale WebSocket connection', { 
          userId: client.userId, 
          clientId,
          inactiveFor: Math.floor(timeSinceLastActivity / 1000) + 's'
        });
        
        // Close the connection
        try {
          client.socket.close(1000, 'Connection timed out due to inactivity');
        } catch (error) {
          // Socket might already be closed
        }
        
        // Remove from clients map
        this.clients.delete(clientId);
        staleCount++;
      } else {
        // Send ping to keep connection alive
        this.sendToClient(clientId, { 
          type: WebSocketMessageType.PING,
          timestamp: new Date().toISOString()
        });
        
        // Check if token needs refreshing
        const lastTokenRefresh = client.lastTokenRefresh || 0;
        const timeSinceLastRefresh = now.getTime() - lastTokenRefresh;
        
        // Check token every hour
        if (timeSinceLastRefresh > 60 * 60 * 1000) {
          this.checkTokenRefresh(clientId, client.socket.data.token);
        }
      }
    }
    
    if (staleCount > 0) {
      logger.info(`Closed ${staleCount} stale WebSocket connections`);
    }
  }

  /**
   * Send notification to a specific user
   */
  sendNotificationToUser(userId: string, notification: any): boolean {
    let sent = false;
    
    for (const [clientId, client] of this.clients.entries()) {
      if (client.userId === userId) {
        const success = this.sendToClient(clientId, {
          type: WebSocketMessageType.NOTIFICATION,
          data: notification,
          timestamp: new Date().toISOString()
        });
        
        if (success) {
          sent = true;
          logger.debug('Notification sent to user', { userId, notificationId: notification.id });
        }
      }
    }
    
    return sent;
  }

  /**
   * Send notification to all users in a tenant
   */
  sendNotificationToTenant(tenantId: string, notification: any): number {
    let sentCount = 0;
    
    for (const [clientId, client] of this.clients.entries()) {
      if (client.tenantId === tenantId) {
        const success = this.sendToClient(clientId, {
          type: WebSocketMessageType.NOTIFICATION,
          data: notification,
          timestamp: new Date().toISOString()
        });
        
        if (success) {
          sentCount++;
        }
      }
    }
    
    if (sentCount > 0) {
      logger.debug('Notification sent to tenant', { 
        tenantId, 
        recipients: sentCount,
        notificationId: notification.id 
      });
    }
    
    return sentCount;
  }

  /**
   * Send notification to users with a specific permission
   */
  sendNotificationByPermission(permission: string, notification: any, tenantId?: number): number {
    let sentCount = 0;
    
    for (const [clientId, client] of this.clients.entries()) {
      // Skip if tenant ID is specified and doesn't match
      if (tenantId !== undefined && client.tenantId !== tenantId) {
        continue;
      }
      
      // Check if user has the required permission
      if (client.permissions?.includes(permission)) {
        const success = this.sendToClient(clientId, {
          type: WebSocketMessageType.NOTIFICATION,
          data: notification,
          timestamp: new Date().toISOString()
        });
        
        if (success) {
          sentCount++;
        }
      }
    }
    
    if (sentCount > 0) {
      logger.debug('Notification sent by permission', { 
        permission, 
        tenantId, 
        recipients: sentCount,
        notificationId: notification.id 
      });
    }
    
    return sentCount;
  }

  /**
   * Send notification to all connected users
   */
  sendNotificationToAll(notification: any): number {
    let sentCount = 0;
    
    for (const clientId of this.clients.keys()) {
      const success = this.sendToClient(clientId, {
        type: WebSocketMessageType.NOTIFICATION,
        data: notification,
        timestamp: new Date().toISOString()
      });
      
      if (success) {
        sentCount++;
      }
    }
    
    if (sentCount > 0) {
      logger.debug('Notification sent to all users', { 
        recipients: sentCount,
        notificationId: notification.id 
      });
    }
    
    return sentCount;
  }

  /**
   * Send message to a specific client
   */
  private sendToClient(clientId: string, data: WebSocketResponse): boolean {
    const client = this.clients.get(clientId);
    
    if (!client) {
      return false;
    }
    
    try {
      client.socket.send(JSON.stringify(data));
      client.lastActivity = new Date(); // Update last activity time
      return true;
    } catch (error) {
      logger.error('Failed to send WebSocket message', {
        error: error instanceof Error ? error.message : 'Unknown error',
        clientId,
        userId: client.userId
      });
      
      // Remove client if socket is closed
      if (!client.socket.readyState) {
        this.clients.delete(clientId);
      }
      
      return false;
    }
  }

  /**
   * Get the number of connected clients
   */
  getConnectedClientsCount(): number {
    return this.clients.size;
  }

  /**
   * Get the number of unique connected users
   */
  getConnectedUsersCount(): number {
    const userIds = new Set<number>();
    
    for (const client of this.clients.values()) {
      userIds.add(client.userId);
    }
    
    return userIds.size;
  }

  /**
   * Get the number of unique connected devices
   */
  getConnectedDevicesCount(): number {
    const devices = new Set<string>();
    
    for (const client of this.clients.values()) {
      if (client.deviceId) {
        devices.add(`${client.userId}-${client.deviceId}`);
      }
    }
    
    return devices.size;
  }

  /**
   * Clean up all connections
   */
  cleanup(): void {
    logger.info(`Cleaning up ${this.clients.size} WebSocket connections`);
    
    for (const [clientId, client] of this.clients.entries()) {
      try {
        client.socket.close(1000, 'Server shutting down');
      } catch (error) {
        // Socket might already be closed
      }
    }
    
    this.clients.clear();
    
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  /**
   * Track connection quality metrics
   */
  trackConnectionQuality(clientId: string): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    // Initialize connection quality tracking if not exists
    if (!client.connectionQuality) {
      client.connectionQuality = {
        latency: [],
        disconnections: 0,
        lastLatencyCheck: Date.now()
      };
    }

    // Send ping to measure latency
    const startTime = Date.now();
    this.sendToClient(clientId, { 
      type: WebSocketMessageType.PING,
      data: { timestamp: startTime },
      timestamp: new Date().toISOString()
    });

    // Update last latency check time
    client.connectionQuality.lastLatencyCheck = startTime;

    // Set up a listener for the pong response in the handleMessage method
    // The latency will be calculated when the pong is received
  }

  /**
   * Calculate and update connection quality metrics
   */
  updateConnectionQuality(clientId: string, latency: number): void {
    const client = this.clients.get(clientId);
    if (!client || !client.connectionQuality) return;

    // Add latency to the tracking array (keep last 10 measurements)
    client.connectionQuality.latency.push(latency);
    if (client.connectionQuality.latency.length > 10) {
      client.connectionQuality.latency.shift();
    }

    // Calculate average latency
    const sum = client.connectionQuality.latency.reduce((a, b) => a + b, 0);
    client.connectionQuality.avgLatency = sum / client.connectionQuality.latency.length;

    // Log connection quality for monitoring
    if (client.connectionQuality.latency.length >= 5) {
      logger.debug('WebSocket connection quality', {
        userId: client.userId,
        clientId,
        avgLatency: client.connectionQuality.avgLatency,
        disconnections: client.connectionQuality.disconnections,
        measurements: client.connectionQuality.latency.length
      });
    }
  }

  /**
   * Start periodic connection quality monitoring
   */
  startConnectionQualityMonitoring(): void {
    setInterval(() => {
      // Check connection quality for all clients every 30 seconds
      for (const [clientId, client] of this.clients.entries()) {
        // Only check if last check was more than 30 seconds ago
        const lastCheck = client.connectionQuality?.lastLatencyCheck || 0;
        if (Date.now() - lastCheck > 30000) {
          this.trackConnectionQuality(clientId);
        }
      }
    }, 30000);
  }
}

// Create singleton instance
export const webSocketManager = new WebSocketManager(); 