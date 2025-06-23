import type { Context } from 'hono';
import * as webPushService from '../services/web-push.service';
import { logger } from '../utils/observability';
import { getUserFromContext } from '../utils/requestUtils';
import { z } from 'zod';

// Schema definitions
export const publicKeyResponseSchema = z.object({
  success: z.boolean(),
  publicKey: z.string().optional(),
  message: z.string().optional()
});

export const subscriptionSchema = z.object({
  subscription: z.object({
    endpoint: z.string(),
    expirationTime: z.number().nullable().optional(),
    keys: z.object({
      p256dh: z.string(),
      auth: z.string()
    })
  })
});

export const subscriptionResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z.object({
    id: z.number()
  }).optional()
});

export const unsubscribeSchema = z.object({
  endpoint: z.string()
});

export const testNotificationResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z.object({
    success: z.number(),
    failure: z.number()
  }).optional()
});

export const vapidKeysResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z.object({
    publicKey: z.string(),
    privateKey: z.string()
  }).optional()
});

/**
 * Get the VAPID public key
 */
export async function getPublicKey(c: Context) {
  try {
    const publicKey = webPushService.getPublicKey();
    
    if (!publicKey) {
      return c.json({
        success: false,
        message: 'Web Push is not configured'
      }, 500);
    }
    
    return c.json({
      success: true,
      publicKey
    });
  } catch (error) {
    logger.error('Error getting public key', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({
      success: false,
      message: 'Failed to get public key'
    }, 500);
  }
}

/**
 * Subscribe to push notifications
 */
export async function subscribe(c: Context) {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return c.json({
        success: false,
        message: 'Unauthorized'
      }, 401);
    }
    
    const { subscription } = await c.req.json();
    
    if (!subscription || !subscription.endpoint || !subscription.keys) {
      return c.json({
        success: false,
        message: 'Invalid subscription'
      }, 400);
    }
    
    // Get user agent for device name
    const userAgent = c.req.header('user-agent') || undefined;
    
    // Store the subscription
    const result = await webPushService.storeSubscription(user.id, subscription, userAgent);
    
    return c.json({
      success: true,
      message: 'Subscription stored successfully',
      data: {
        id: result.id
      }
    });
  } catch (error) {
    logger.error('Error subscribing to push notifications', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({
      success: false,
      message: 'Failed to subscribe to push notifications'
    }, 500);
  }
}

/**
 * Unsubscribe from push notifications
 */
export async function unsubscribe(c: Context) {
  try {
    const { endpoint } = await c.req.json();
    
    if (!endpoint) {
      return c.json({
        success: false,
        message: 'Invalid endpoint'
      }, 400);
    }
    
    // Remove the subscription
    const result = await webPushService.removeSubscription(endpoint);
    
    if (result) {
      return c.json({
        success: true,
        message: 'Unsubscribed successfully'
      });
    } else {
      return c.json({
        success: false,
        message: 'Subscription not found'
      }, 404);
    }
  } catch (error) {
    logger.error('Error unsubscribing from push notifications', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({
      success: false,
      message: 'Failed to unsubscribe from push notifications'
    }, 500);
  }
}

/**
 * Send a test notification
 */
export async function sendTestNotification(c: Context) {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return c.json({
        success: false,
        message: 'Unauthorized'
      }, 401);
    }
    
    // Get custom notification data from request if provided
    const { title, body, image, actions } = await c.req.json().catch(() => ({
      title: 'Test Notification',
      body: 'This is a test notification from the web push server.',
    }));
    
    // Send test notification to the user
    const result = await webPushService.sendNotificationToUser(user.id, {
      title: title || 'Test Notification',
      body: body || 'This is a test notification from the web push server.',
      icon: '/img/notification-icon.png',
      image: image, // Support for rich notification with image
      data: {
        url: '/notifications',
        timestamp: new Date().toISOString()
      },
      actions: actions || [
        {
          action: 'view',
          title: 'View All'
        },
        {
          action: 'dismiss',
          title: 'Dismiss'
        }
      ],
      tag: 'test-notification', // Group test notifications
    });
    
    if (result.success > 0) {
      return c.json({
        success: true,
        message: `Sent ${result.success} notification(s) successfully`,
        data: result
      });
    } else if (result.success === 0 && result.failure === 0) {
      return c.json({
        success: false,
        message: 'No subscriptions found for this user',
        data: result
      }, 404);
    } else {
      return c.json({
        success: false,
        message: 'Failed to send notifications',
        data: result
      }, 500);
    }
  } catch (error) {
    logger.error('Error sending test notification', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({
      success: false,
      message: 'Failed to send test notification'
    }, 500);
  }
}

/**
 * Generate new VAPID keys (admin only)
 */
export async function generateVapidKeys(c: Context) {
  try {
    // This should be restricted to admins only
    const keys = webPushService.generateVapidKeys();
    
    return c.json({
      success: true,
      message: 'VAPID keys generated successfully',
      data: {
        publicKey: keys.publicKey,
        privateKey: keys.privateKey
      }
    });
  } catch (error) {
    logger.error('Error generating VAPID keys', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({
      success: false,
      message: 'Failed to generate VAPID keys'
    }, 500);
  }
} 