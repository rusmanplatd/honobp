# Web Push Notification System

This document describes the web push notification system implemented in Hono BP.

## Overview

The web push notification system allows sending push notifications to web browsers using the Web Push API. This enables reaching users even when they're not actively using the application.

## Architecture

The system consists of the following components:

1. **Server-side Service**: A TypeScript service that handles subscription management and sending notifications.
2. **Client-side JavaScript**: A JavaScript library for subscribing to notifications in the browser.
3. **Service Worker**: A JavaScript file that runs in the background and handles incoming push notifications.
4. **Demo Page**: A HTML page demonstrating the web push functionality.

## Setup Instructions

### 1. Generate VAPID Keys

VAPID (Voluntary Application Server Identification) keys are required for authenticating the server when sending push notifications.

```bash
bun run scripts/generate-vapid-keys.ts
```

Add the generated keys to your `.env` file:

```
WEB_PUSH_PUBLIC_KEY=your_public_key
WEB_PUSH_PRIVATE_KEY=your_private_key
```

### 2. Configure the Service Worker

The service worker is already set up at `public/js/service-worker.js`. It handles:
- Caching static assets for offline use
- Processing incoming push notifications
- Managing notification clicks

### 3. Integrate Client-side Code

Include the web push client in your HTML:

```html
<script src="/js/web-push-client.js"></script>
```

Initialize the client:

```javascript
document.addEventListener('DOMContentLoaded', async () => {
  if (window.webPushClient.isPushSupported()) {
    await webPushClient.initialize();
  }
});
```

### 4. Subscribe Users to Notifications

```javascript
// Request permission and subscribe
const subscribed = await webPushClient.subscribe();
if (subscribed) {
  console.log('Successfully subscribed to notifications');
}
```

## API Endpoints

| Endpoint | Method | Description | Auth Required |
|----------|--------|-------------|--------------|
| `/api/web-push/public-key` | GET | Get the VAPID public key | No |
| `/api/web-push/subscribe` | POST | Subscribe to notifications | Yes |
| `/api/web-push/unsubscribe` | POST | Unsubscribe from notifications | No |
| `/api/web-push/test` | POST | Send a test notification | Yes |
| `/api/web-push/generate-keys` | POST | Generate new VAPID keys | Admin only |

## Sending Notifications

### From the Server

```typescript
import { webPushService } from '../services/web-push.service';

// Send to a specific user
await webPushService.sendNotificationToUser(userId, {
  title: 'Notification Title',
  body: 'Notification message',
  icon: '/img/notification-icon.png',
  data: {
    url: '/some-page',
    additionalData: 'value'
  }
});
```

### Notification Payload Structure

```typescript
{
  title: string;       // Notification title
  body: string;        // Notification message
  icon?: string;       // URL to notification icon
  badge?: string;      // URL to notification badge
  data?: any;          // Additional data to send
  actions?: Array<{    // Notification action buttons
    action: string;    // Action identifier
    title: string;     // Button text
    icon?: string;     // Button icon
  }>;
}
```

## Demo Page

A demo page is available at `/web-push-demo` to test the web push functionality.

## Browser Compatibility

The Web Push API is supported in:
- Chrome 50+
- Firefox 44+
- Edge 17+
- Safari 16.4+ (macOS 13.3+)
- Opera 37+

Mobile support:
- Chrome for Android 81+
- Firefox for Android 48+
- Safari on iOS 16.4+

## Security Considerations

1. VAPID keys should be kept secure
2. The private key should never be exposed to clients
3. Always use HTTPS for web push
4. Validate subscription objects before storing them
5. Handle expired subscriptions properly

## Troubleshooting

- **Push not working**: Check if service worker is registered correctly
- **Subscription fails**: Ensure the site is using HTTPS
- **Notifications not showing**: Check browser notification permissions
- **Service worker not updating**: Clear browser cache 