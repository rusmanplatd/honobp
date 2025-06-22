# WebSocket Notifications

This document explains how to use the WebSocket notification system in the API.

## Overview

The WebSocket notification system allows real-time communication between the server and clients. It supports:

- User-specific notifications
- Tenant-wide broadcasts
- Permission-based notifications
- Secure authentication
- Automatic reconnection
- Token refresh

## Authentication

WebSocket connections are authenticated using JWT tokens. To connect:

1. Obtain a valid JWT token from the authentication endpoint
2. Connect to the WebSocket endpoint with the token as a query parameter:

```
ws://your-api-url/ws?token=your-jwt-token
```

## Connection Lifecycle

### Connection

When a client connects, the server:

1. Verifies the JWT token
2. Extracts user ID, tenant ID, and permissions
3. Stores the connection with a unique client ID
4. Sends a welcome message to confirm the connection

### Message Types

The WebSocket system supports several message types:

#### Server to Client

- `connection`: Connection status messages
- `notification`: Notification data
- `error`: Error messages
- `pong`: Response to ping messages

#### Client to Server

- `ping`: Keep-alive message
- `read`: Acknowledge a notification
- `auth_refresh`: Refresh the authentication token

### Example Messages

#### Connection Success

```json
{
  "type": "connection",
  "message": "Connected to notification service",
  "timestamp": "2023-06-15T10:30:00.000Z"
}
```

#### Notification

```json
{
  "type": "notification",
  "data": {
    "id": "123",
    "title": "New Message",
    "body": "You have a new message from User X",
    "createdAt": "2023-06-15T10:30:00.000Z",
    "metadata": {
      "senderId": 456,
      "conversationId": 789
    }
  },
  "timestamp": "2023-06-15T10:30:00.000Z"
}
```

#### Error

```json
{
  "type": "error",
  "error": "Invalid message format",
  "timestamp": "2023-06-15T10:30:00.000Z"
}
```

### Disconnection

Connections are automatically closed in the following cases:

- Client explicitly closes the connection
- Token expires and is not refreshed
- Server shuts down
- Connection is idle for more than 5 minutes

## Sending Notifications

The server provides several methods to send notifications:

### User-specific Notifications

Send a notification to a specific user, regardless of how many devices they have connected:

```typescript
webSocketManager.sendNotificationToUser(userId, notification);
```

### Tenant-wide Notifications

Send a notification to all users in a specific tenant:

```typescript
webSocketManager.sendNotificationToTenant(tenantId, notification);
```

### Permission-based Notifications

Send a notification to all users with a specific permission:

```typescript
webSocketManager.sendNotificationByPermission(permission, notification, tenantId);
```

### Broadcast to All

Send a notification to all connected users:

```typescript
webSocketManager.sendNotificationToAll(notification);
```

## Client Implementation

Here's a basic example of a client implementation:

```javascript
class NotificationClient {
  constructor(apiUrl, getToken) {
    this.apiUrl = apiUrl;
    this.getToken = getToken;
    this.ws = null;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 1000;
    this.pingInterval = null;
  }

  connect() {
    const token = this.getToken();
    if (!token) {
      console.error('No token available');
      return;
    }

    this.ws = new WebSocket(`${this.apiUrl}/ws?token=${token}`);

    this.ws.onopen = () => {
      console.log('WebSocket connected');
      this.reconnectAttempts = 0;
      this.startPingInterval();
    };

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        this.handleMessage(data);
      } catch (error) {
        console.error('Failed to parse message', error);
      }
    };

    this.ws.onclose = (event) => {
      console.log('WebSocket disconnected', event.code, event.reason);
      this.stopPingInterval();
      this.attemptReconnect();
    };

    this.ws.onerror = (error) => {
      console.error('WebSocket error', error);
    };
  }

  handleMessage(data) {
    switch (data.type) {
      case 'connection':
        console.log('Connection status:', data.message);
        break;
      case 'notification':
        this.onNotification(data.data);
        break;
      case 'error':
        console.error('Server error:', data.error);
        break;
      case 'pong':
        // Ping response received
        break;
      default:
        console.warn('Unknown message type:', data.type);
    }
  }

  onNotification(notification) {
    // Override this method to handle notifications
    console.log('Notification received:', notification);
  }

  sendPing() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'ping' }));
    }
  }

  markAsRead(notificationId) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'read',
        notificationId
      }));
    }
  }

  refreshToken() {
    const token = this.getToken();
    if (!token) return;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'auth_refresh',
        token
      }));
    }
  }

  startPingInterval() {
    this.pingInterval = setInterval(() => this.sendPing(), 30000);
  }

  stopPingInterval() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  attemptReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.log('Max reconnect attempts reached');
      return;
    }

    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
    
    console.log(`Attempting to reconnect in ${delay}ms (attempt ${this.reconnectAttempts})`);
    
    setTimeout(() => this.connect(), delay);
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.stopPingInterval();
  }
}
```

## Example Usage

```javascript
// Create a notification client
const client = new NotificationClient('https://api.example.com', () => {
  // Return the current JWT token
  return localStorage.getItem('jwt_token');
});

// Override the notification handler
client.onNotification = (notification) => {
  console.log('New notification:', notification);
  // Display the notification to the user
  showNotification(notification);
};

// Connect to the WebSocket server
client.connect();

// Later, when the user views a notification
function markNotificationAsRead(notificationId) {
  client.markAsRead(notificationId);
}

// When the user logs out
function logout() {
  client.disconnect();
}
```

## Security Considerations

- Always use HTTPS/WSS in production
- Validate and sanitize all incoming messages
- Implement proper token expiration and refresh mechanisms
- Use permission checks for all notifications
- Monitor for unusual connection patterns
- Implement rate limiting on WebSocket connections

## API Endpoints

### Register WebSocket Device

```http
POST /api/notifications/devices/websocket
Authorization: Bearer <token>
Content-Type: application/json

{
  "deviceToken": "unique-device-token",
  "deviceName": "My Browser",
  "deviceType": "web"
}
```

### Unregister WebSocket Device

```http
DELETE /api/notifications/devices/websocket/{deviceToken}
Authorization: Bearer <token>
```

### Get WebSocket Status (Admin Only)

```http
GET /api/observability/websocket-status
Authorization: Bearer <token>
```

## Best Practices

1. **Reconnection Logic**: Implement exponential backoff for reconnection attempts.
2. **Connection Status**: Show connection status to users and provide manual reconnect option.
3. **Offline Support**: Queue notifications when offline and sync when reconnected.
4. **Security**: Always validate tokens on both client and server sides.
5. **Heartbeat**: Implement ping/pong mechanism to detect disconnections.

## Limitations

- WebSockets may be blocked by some corporate firewalls or proxies.
- Connections may drop unexpectedly, requiring reconnection logic.
- Long-lived connections require proper server-side management to avoid resource leaks.

## Troubleshooting

- Check browser console for connection errors.
- Verify that the JWT token is valid and not expired.
- Ensure the WebSocket server is running and accessible.
- Check for network issues or firewall restrictions. 