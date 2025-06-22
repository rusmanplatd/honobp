# Notification System

The notification system provides a comprehensive solution for sending and managing notifications to users through multiple channels.

## Features

- **Multi-channel Notifications**: Send notifications via email, SMS, push notifications, and in-app messages
- **Notification Templates**: Create and manage reusable templates for different notification types
- **User Preferences**: Allow users to customize their notification preferences by category
- **Delivery Tracking**: Track the delivery status of notifications across channels
- **Admin Controls**: Manage notification templates and send notifications to users

## API Endpoints

### User Endpoints

| Method | Endpoint                      | Description                           | Authentication |
|--------|-------------------------------|---------------------------------------|---------------|
| GET    | `/api/notifications`          | Get user's notifications              | Required      |
| GET    | `/api/notifications/unread-count` | Get count of unread notifications | Required      |
| PUT    | `/api/notifications/:id/read` | Mark notification as read             | Required      |
| PUT    | `/api/notifications/mark-all-read` | Mark all notifications as read   | Required      |
| DELETE | `/api/notifications/:id`      | Delete notification                   | Required      |
| GET    | `/api/notifications/preferences` | Get notification preferences       | Required      |
| PUT    | `/api/notifications/preferences` | Update notification preferences    | Required      |

### Admin Endpoints

| Method | Endpoint                             | Description                      | Authentication | Permission          |
|--------|------------------------------------|----------------------------------|---------------|---------------------|
| POST   | `/api/notifications/admin/send/:userId` | Send notification to user    | Required      | notifications:manage |
| GET    | `/api/notifications/admin/templates` | Get notification templates      | Required      | notifications:manage |
| POST   | `/api/notifications/admin/templates` | Create notification template    | Required      | notifications:manage |
| PUT    | `/api/notifications/admin/templates/:id` | Update notification template | Required      | notifications:manage |
| DELETE | `/api/notifications/admin/templates/:id` | Delete notification template | Required      | notifications:manage |

## Database Schema

The notification system uses the following tables:

- `notification_templates`: Stores reusable notification templates
- `notifications`: Stores user notifications
- `notification_channels`: Stores user notification channel configurations
- `notification_deliveries`: Tracks delivery status of notifications
- `notification_preferences`: Stores user notification preferences by category

## Notification Channels

The system supports the following notification channels:

- **Email**: Sends notifications via email using the configured SMTP server
- **SMS**: Sends notifications via SMS using the configured SMS provider
- **Push**: Sends push notifications (placeholder for future implementation)
- **In-App**: Displays notifications within the application

## Implementation Details

### Notification Service

The notification service (`src/services/notification.service.ts`) provides methods for:

- Creating and sending notifications
- Managing notification templates
- Tracking notification delivery status
- Managing user notification preferences
- Retrieving user notifications

### Notification Controller

The notification controller (`src/controllers/notification.controller.ts`) handles API requests for:

- Getting user notifications
- Marking notifications as read
- Deleting notifications
- Managing notification preferences
- Managing notification templates (admin only)

### Notification Types

Notifications can be categorized into the following types:

- `info`: Informational notifications
- `warning`: Warning notifications
- `error`: Error notifications
- `success`: Success notifications

### Notification Preferences

Users can set their notification preferences by category. Each preference includes:

- `category`: The notification category (e.g., 'security', 'marketing', 'updates')
- `channels`: Array of enabled channels for this category
- `enabled`: Whether notifications for this category are enabled

## Usage Examples

### Sending a Notification

```typescript
const notificationService = new NotificationService();

await notificationService.sendNotification({
  userId: 123,
  title: 'Welcome!',
  content: 'Welcome to our platform. We're glad to have you here.',
  type: NotificationType.INFO,
  channels: [NotificationChannel.EMAIL, NotificationChannel.IN_APP],
});
```

### Creating a Notification Template

```typescript
const notificationService = new NotificationService();

await notificationService.createNotificationTemplate({
  name: 'welcome-email',
  description: 'Welcome email for new users',
  type: 'email',
  subject: 'Welcome to Our Platform',
  content: 'Hello {{name}}, welcome to our platform!',
  variables: ['name'],
});
```

### Setting User Notification Preferences

```typescript
const notificationService = new NotificationService();

await notificationService.updateNotificationPreferences(
  userId,
  'security',
  ['email', 'in-app'],
  true
);
```

## WebSocket Notifications

The notification system supports real-time WebSocket notifications. This allows clients to receive notifications instantly without polling.

### WebSocket Connection

To connect to the WebSocket notification service, clients need to establish a WebSocket connection with a valid JWT token:

```javascript
// Create WebSocket connection with the token for authentication
const ws = new WebSocket(`wss://your-api-domain.com/ws?token=${accessToken}`);
```

### Message Types

#### Server to Client Messages

The server sends the following message types:

1. **Connection Message**
   ```json
   {
     "type": "connection",
     "message": "Connected to notification service"
   }
   ```

2. **Notification Message**
   ```json
   {
     "type": "notification",
     "data": {
       "id": 123,
       "title": "New message",
       "content": "You have received a new message from User",
       "type": "info",
       "createdAt": "2023-06-15T10:30:00Z",
       "metadata": {
         "senderId": 456,
         "conversationId": 789
       }
     }
   }
   ```

3. **Pong Response**
   ```json
   {
     "type": "pong"
   }
   ```

#### Client to Server Messages

The client can send the following message types:

1. **Ping Message** (to keep connection alive)
   ```json
   {
     "type": "ping"
   }
   ```

2. **Read Receipt** (to acknowledge notification)
   ```json
   {
     "type": "read",
     "notificationId": 123
   }
   ```

### Device Management

Clients can register and manage WebSocket devices:

#### Register WebSocket Device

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

#### Unregister WebSocket Device

```http
DELETE /api/notifications/devices/websocket/{deviceToken}
Authorization: Bearer <token>
```

### WebSocket Status (Admin Only)

Administrators can view WebSocket connection status:

```http
GET /api/observability/websocket-status
Authorization: Bearer <token>
```

Response:
```json
{
  "success": true,
  "data": {
    "connectedClients": 42,
    "connectedUsers": 36,
    "jobs": [
      {
        "name": "cleanup-tokens",
        "interval": 3600000,
        "lastRun": "2023-06-15T10:30:00Z"
      },
      {
        "name": "cleanup-websocket-devices",
        "interval": 86400000,
        "lastRun": "2023-06-15T00:00:00Z"
      }
    ]
  }
}
```

### Best Practices

1. **Reconnection Logic**: Implement exponential backoff for reconnection attempts.
2. **Connection Status**: Show connection status to users and provide manual reconnect option.
3. **Offline Support**: Queue notifications when offline and sync when reconnected.
4. **Security**: Validate the token on both client and server sides. 