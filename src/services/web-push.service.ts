import webPush from 'web-push';
import { db } from '../db';
import { notificationWebsocketDevices } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import { env } from '../config/env';
import { logger } from '../utils/observability';

/**
 * Web Push Notification Service
 * 
 * This service handles web push notifications using the Web Push API
 * It manages VAPID keys, subscription storage, and notification sending
 */
export class WebPushService {
  private readonly vapidPublicKey: string;
  private readonly vapidPrivateKey: string;
  private initialized: boolean = false;

  constructor() {
    this.vapidPublicKey = env.WEB_PUSH_PUBLIC_KEY || '';
    this.vapidPrivateKey = env.WEB_PUSH_PRIVATE_KEY || '';
    this.initialize();
  }

  /**
   * Initialize the web push service
   */
  private initialize(): void {
    if (!this.vapidPublicKey || !this.vapidPrivateKey) {
      logger.warn('Web Push VAPID keys not configured. Web push notifications will not work.');
      return;
    }

    try {
      // Set VAPID details
      webPush.setVapidDetails(
        `mailto:${env.SMTP_FROM}`,
        this.vapidPublicKey,
        this.vapidPrivateKey
      );
      
      this.initialized = true;
      logger.info('Web Push service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Web Push service', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Generate VAPID keys
   * 
   * Use this method to generate new VAPID keys for your application
   * The keys should be stored securely and added to your environment variables
   */
  static generateVapidKeys(): { publicKey: string; privateKey: string } {
    const vapidKeys = webPush.generateVAPIDKeys();
    return {
      publicKey: vapidKeys.publicKey,
      privateKey: vapidKeys.privateKey
    };
  }

  /**
   * Get the VAPID public key
   * 
   * This key is sent to clients for subscription
   */
  getPublicKey(): string {
    return this.vapidPublicKey;
  }

  /**
   * Store a push subscription
   * 
   * @param userId User ID
   * @param subscription Push subscription object
   * @param userAgent User agent string
   * @returns The stored subscription
   */
  async storeSubscription(userId: number, subscription: webPush.PushSubscription, userAgent?: string): Promise<any> {
    try {
      // Store the subscription in the database
      const result = await db.insert(notificationWebsocketDevices).values({
        userId,
        deviceToken: JSON.stringify(subscription),
        deviceType: 'web-push',
        deviceName: userAgent || 'Web Browser',
        lastActiveAt: new Date(),
      }).returning();

      return result[0];
    } catch (error) {
      logger.error('Failed to store push subscription', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId
      });
      throw error;
    }
  }

  /**
   * Remove a push subscription
   * 
   * @param endpoint Subscription endpoint
   * @returns Boolean indicating success
   */
  async removeSubscription(endpoint: string): Promise<boolean> {
    try {
      // Find subscriptions with this endpoint
      const subscriptions = await db.select()
        .from(notificationWebsocketDevices)
        .where(
          and(
            eq(notificationWebsocketDevices.deviceType, 'web-push')
          )
        );

      // Filter subscriptions by endpoint
      const matchingSubscriptions = subscriptions.filter(sub => {
        try {
          const parsedToken = JSON.parse(sub.deviceToken);
          return parsedToken.endpoint === endpoint;
        } catch {
          return false;
        }
      });

      if (matchingSubscriptions.length === 0) {
        return false;
      }

      // Delete the subscription
      for (const sub of matchingSubscriptions) {
        await db.delete(notificationWebsocketDevices)
          .where(eq(notificationWebsocketDevices.id, sub.id));
      }

      return true;
    } catch (error) {
      logger.error('Failed to remove push subscription', {
        error: error instanceof Error ? error.message : 'Unknown error',
        endpoint: endpoint.substring(0, 30) + '...'
      });
      return false;
    }
  }

  /**
   * Get all subscriptions for a user
   * 
   * @param userId User ID
   * @returns Array of push subscriptions
   */
  async getUserSubscriptions(userId: number): Promise<webPush.PushSubscription[]> {
    try {
      const devices = await db.select()
        .from(notificationWebsocketDevices)
        .where(
          and(
            eq(notificationWebsocketDevices.userId, userId),
            eq(notificationWebsocketDevices.deviceType, 'web-push')
          )
        );

      // Parse the subscription objects
      return devices.map(device => {
        try {
          return JSON.parse(device.deviceToken);
        } catch {
          return null;
        }
      }).filter(Boolean) as webPush.PushSubscription[];
    } catch (error) {
      logger.error('Failed to get user push subscriptions', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId
      });
      return [];
    }
  }

  /**
   * Send a push notification to a subscription
   * 
   * @param subscription Push subscription object
   * @param payload Notification payload
   * @returns Boolean indicating success
   */
  async sendNotification(
    subscription: webPush.PushSubscription, 
    payload: { 
      title: string; 
      body: string; 
      icon?: string; 
      badge?: string;
      data?: any;
      actions?: Array<{ action: string; title: string; icon?: string }>;
    }
  ): Promise<boolean> {
    if (!this.initialized) {
      logger.warn('Web Push service not initialized, cannot send notification');
      return false;
    }

    try {
      // Prepare the notification payload
      const notificationPayload = JSON.stringify({
        title: payload.title,
        body: payload.body,
        icon: payload.icon || '/img/notification-icon.png',
        badge: payload.badge || '/img/notification-badge.png',
        data: payload.data || {},
        actions: payload.actions || [],
        timestamp: new Date().getTime()
      });

      // Send the notification
      await webPush.sendNotification(subscription, notificationPayload);
      
      logger.info('Web Push notification sent successfully', {
        endpoint: subscription.endpoint.substring(0, 30) + '...'
      });
      
      return true;
    } catch (error) {
      // Check if subscription has expired
      if (
        error && 
        typeof error === 'object' && 
        'statusCode' in error && 
        error.statusCode === 410
      ) {
        logger.info('Subscription has expired or been unsubscribed', {
          endpoint: subscription.endpoint.substring(0, 30) + '...'
        });
        
        // Remove the expired subscription
        await this.removeSubscription(subscription.endpoint);
      } else {
        logger.error('Failed to send web push notification', {
          error: error instanceof Error ? error.message : 'Unknown error',
          endpoint: subscription.endpoint.substring(0, 30) + '...'
        });
      }
      
      return false;
    }
  }

  /**
   * Send a notification to all of a user's subscriptions
   * 
   * @param userId User ID
   * @param payload Notification payload
   * @returns Object with success count and failure count
   */
  async sendNotificationToUser(
    userId: number, 
    payload: { 
      title: string; 
      body: string; 
      icon?: string; 
      badge?: string;
      data?: any;
      actions?: Array<{ action: string; title: string; icon?: string }>;
    }
  ): Promise<{ success: number; failure: number }> {
    try {
      // Get all of the user's subscriptions
      const subscriptions = await this.getUserSubscriptions(userId);
      
      if (subscriptions.length === 0) {
        logger.debug('No web push subscriptions found for user', { userId });
        return { success: 0, failure: 0 };
      }
      
      // Send notification to each subscription
      const results = await Promise.all(
        subscriptions.map(subscription => this.sendNotification(subscription, payload))
      );
      
      // Count successes and failures
      const success = results.filter(result => result).length;
      const failure = results.filter(result => !result).length;
      
      return { success, failure };
    } catch (error) {
      logger.error('Failed to send notifications to user', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId
      });
      
      return { success: 0, failure: 1 };
    }
  }
}

// Create a singleton instance
export const webPushService = new WebPushService(); 