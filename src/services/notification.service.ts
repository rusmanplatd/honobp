import { eq, and, desc, isNull, sql, or } from 'drizzle-orm';
import { db } from '../db';
import { 
  notifications, 
  notificationTemplates, 
  notificationChannels,
  notificationDeliveries,
  notificationPreferences,
  notificationWebsocketDevices,
  type Notification,
  type NotificationTemplate,
  type NotificationChannel as DbNotificationChannel,
  type NotificationDelivery,
  type NotificationPreference,
  type NotificationWebsocketDevice,
  type NewNotification,
  type NewNotificationTemplate,
  type NewNotificationChannel,
  type NewNotificationDelivery,
  type NewNotificationPreference,
  type NewNotificationWebsocketDevice,
  users,
  userTenants,
  userPermissions,
  permissions,
  userRoles
} from '../db/schema';
import { logger } from '../utils/observability';
import { sendEmail } from '../utils/email';
import { sendSMS } from '../utils/sms';
import { webSocketManager } from '../utils/websocket';
import { webPushService } from './web-push.service';

export enum NotificationType {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  SUCCESS = 'success'
}

export enum NotificationChannel {
  EMAIL = 'email',
  SMS = 'sms',
  PUSH = 'push',
  IN_APP = 'in-app',
  WEBSOCKET = 'websocket'
}

export enum NotificationStatus {
  UNREAD = 'unread',
  READ = 'read'
}

export enum NotificationDeliveryStatus {
  PENDING = 'pending',
  SENT = 'sent',
  DELIVERED = 'delivered',
  FAILED = 'failed'
}

export interface CreateNotificationOptions {
  userId: number;
  tenantId?: number;
  templateId?: number;
  title: string;
  content: string;
  type: NotificationType;
  channels?: NotificationChannel[];
  metadata?: Record<string, any>;
  expiresAt?: Date;
}

export interface SendNotificationOptions {
  userId: number;
  tenantId?: number;
  templateId?: number;
  title: string;
  content: string;
  type: NotificationType;
  channels?: NotificationChannel[];
  metadata?: Record<string, any>;
  expiresAt?: Date;
}

export interface RenderTemplateOptions {
  templateId: number;
  data: Record<string, any>;
}

export interface BatchNotificationOptions {
  userIds: number[];
  tenantId?: number;
  templateId?: number;
  title: string;
  content: string;
  type: NotificationType;
  channels?: NotificationChannel[];
  metadata?: Record<string, any>;
  expiresAt?: Date;
}

export interface UserActivityFilter {
  lastActiveAfter?: Date;
  lastActiveBefore?: Date;
  hasLoggedInSince?: Date;
  hasNotLoggedInSince?: Date;
  tenantId?: number;
  withPermission?: string;
  withRole?: number;
}

/**
 * Notification Service
 * 
 * Handles storing, retrieving, and managing notifications
 */
export class NotificationService {
  private static instance: NotificationService;

  private constructor() {
    logger.info('Notification service initialized');
  }

  /**
   * Get singleton instance
   */
  public static getInstance(): NotificationService {
    if (!NotificationService.instance) {
      NotificationService.instance = new NotificationService();
    }
    return NotificationService.instance;
  }

  /**
   * Create a notification for a user
   * 
   * @param userId User ID
   * @param title Notification title
   * @param message Notification message
   * @param type Notification type (info, warning, error, success)
   * @param data Additional data
   * @param sendPush Whether to send a push notification
   * @returns The created notification
   */
  async createNotification(
    userId: number,
    title: string,
    message: string,
    type: 'info' | 'warning' | 'error' | 'success' = 'info',
    data: Record<string, any> = {},
    sendPush: boolean = true
  ) {
    try {
      // Create notification in database
      const [notification] = await db.insert(notifications)
        .values({
          userId,
          title,
          content: message,
          message,
          type,
          status: 'unread',
          isRead: false,
          data: JSON.stringify(data),
          createdAt: new Date(),
        })
        .returning();

      // Send push notification if enabled
      if (sendPush) {
        await webPushService.sendNotificationToUser(userId, {
          title,
          body: message,
          data: {
            ...data,
            notificationId: notification.id,
            type
          }
        });
      }

      return notification;
    } catch (error) {
      logger.error('Failed to create notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId
      });
      throw error;
    }
  }

  /**
   * Get notifications for a user
   * 
   * @param userId User ID
   * @param limit Maximum number of notifications to retrieve
   * @param offset Offset for pagination
   * @param includeRead Whether to include read notifications
   * @returns Array of notifications
   */
  async getUserNotifications(
    userId: number,
    limit: number = 10,
    offset: number = 0,
    includeRead: boolean = true
  ) {
    try {
      let query = db.select()
        .from(notifications)
        .where(eq(notifications.userId, userId));

      if (!includeRead) {
        query = query.where(eq(notifications.isRead, false));
      }

      const results = await query
        .orderBy(desc(notifications.createdAt))
        .limit(limit)
        .offset(offset);

      return results;
    } catch (error) {
      logger.error('Failed to get user notifications', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId
      });
      return [];
    }
  }

  /**
   * Get unread notification count for a user
   * 
   * @param userId User ID
   * @returns Number of unread notifications
   */
  async getUnreadCount(userId: number): Promise<number> {
    try {
      const result = await db
        .select({ count: sql<number>`count(*)` })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, userId),
            eq(notifications.isRead, false)
          )
        );

      return result[0]?.count || 0;
    } catch (error) {
      logger.error('Failed to get unread notification count', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId
      });
      return 0;
    }
  }

  /**
   * Mark a notification as read
   * 
   * @param notificationId Notification ID
   * @param userId User ID (for security)
   * @returns Boolean indicating success
   */
  async markAsRead(notificationId: number, userId: number): Promise<boolean> {
    try {
      const result = await db.update(notifications)
        .set({ 
          isRead: true, 
          status: 'read',
          readAt: new Date() 
        })
        .where(
          and(
            eq(notifications.id, notificationId),
            eq(notifications.userId, userId)
          )
        );

      return true;
    } catch (error) {
      logger.error('Failed to mark notification as read', {
        error: error instanceof Error ? error.message : 'Unknown error',
        notificationId,
        userId
      });
      return false;
    }
  }

  /**
   * Mark all notifications as read for a user
   * 
   * @param userId User ID
   * @returns Number of notifications marked as read
   */
  async markAllAsRead(userId: number): Promise<number> {
    try {
      const result = await db.update(notifications)
        .set({ 
          isRead: true,
          status: 'read',
          readAt: new Date() 
        })
        .where(
          and(
            eq(notifications.userId, userId),
            eq(notifications.isRead, false)
          )
        );

      return result.rowCount || 0;
    } catch (error) {
      logger.error('Failed to mark all notifications as read', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId
      });
      return 0;
    }
  }

  /**
   * Delete a notification
   * 
   * @param notificationId Notification ID
   * @param userId User ID (for security)
   * @returns Boolean indicating success
   */
  async deleteNotification(notificationId: number, userId: number): Promise<boolean> {
    try {
      await db.delete(notifications)
        .where(
          and(
            eq(notifications.id, notificationId),
            eq(notifications.userId, userId)
          )
        );

      return true;
    } catch (error) {
      logger.error('Failed to delete notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        notificationId,
        userId
      });
      return false;
    }
  }

  /**
   * Delete all notifications for a user
   * 
   * @param userId User ID
   * @returns Number of notifications deleted
   */
  async deleteAllNotifications(userId: number): Promise<number> {
    try {
      const result = await db.delete(notifications)
        .where(eq(notifications.userId, userId));

      return result.rowCount || 0;
    } catch (error) {
      logger.error('Failed to delete all notifications', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId
      });
      return 0;
    }
  }

  /**
   * Create a notification for multiple users
   * 
   * @param userIds Array of user IDs
   * @param title Notification title
   * @param message Notification message
   * @param type Notification type
   * @param data Additional data
   * @param sendPush Whether to send push notifications
   * @returns Number of notifications created
   */
  async createBulkNotifications(
    userIds: number[],
    title: string,
    message: string,
    type: 'info' | 'warning' | 'error' | 'success' = 'info',
    data: Record<string, any> = {},
    sendPush: boolean = true
  ): Promise<number> {
    try {
      const now = new Date();
      
      // Create notifications in database
      const values = userIds.map(userId => ({
        userId,
        title,
        message,
        type,
        data: JSON.stringify(data),
        isRead: false,
        createdAt: now,
      }));

      const result = await db.insert(notifications)
        .values(values);

      // Send push notifications if enabled
      if (sendPush) {
        for (const userId of userIds) {
          await webPushService.sendNotificationToUser(userId, {
            title,
            body: message,
            data: {
              ...data,
              type
            }
          }).catch(err => {
            logger.error('Failed to send push notification', {
              error: err instanceof Error ? err.message : 'Unknown error',
              userId
            });
          });
        }
      }

      return result.rowCount || 0;
    } catch (error) {
      logger.error('Failed to create bulk notifications', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userCount: userIds.length
      });
      return 0;
    }
  }

  /**
   * Send a notification through multiple channels
   */
  async sendNotification(options: SendNotificationOptions): Promise<boolean> {
    try {
      // Create in-app notification record
      const notification = await this.createNotification(options.userId, options.title, options.content, options.type as NotificationType, options.metadata || {}, options.channels?.includes(NotificationChannel.PUSH) || false);
      
      if (!notification) {
        return false;
      }

      // Determine which channels to use
      const channels = options.channels || [NotificationChannel.IN_APP];
      
      // Get user's notification preferences
      const preferences = await this.getUserNotificationPreferences(options.userId, options.tenantId);
      
      // Send through each channel
      const deliveryPromises = channels.map(async (channel) => {
        // Check if user has enabled this channel
        const isChannelEnabled = this.isChannelEnabledForUser(preferences, channel);
        
        if (!isChannelEnabled) {
          return null;
        }

        // Create delivery record
        const deliveryResult = await db.insert(notificationDeliveries).values({
          notificationId: notification.id,
          channel: channel.toString(),
          status: NotificationDeliveryStatus.PENDING,
        }).returning();
        
        const delivery = deliveryResult[0];
        if (!delivery) {
          logger.error('Failed to create delivery record', {
            notificationId: notification.id,
            channel,
          });
          return false;
        }
        
        // Send through the appropriate channel
        let success = false;
        
        try {
          switch (channel) {
            case NotificationChannel.EMAIL:
              success = await this.sendEmailNotification(options.userId, options.title, options.content);
              break;
            case NotificationChannel.SMS:
              success = await this.sendSMSNotification(options.userId, options.content);
              break;
            case NotificationChannel.PUSH:
              success = await this.sendPushNotification(options.userId, options.title, options.content);
              break;
            case NotificationChannel.WEBSOCKET:
              success = this.sendWebSocketNotification(options.userId, notification);
              break;
            case NotificationChannel.IN_APP:
              // Already created the in-app notification
              success = true;
              break;
          }
          
          // Update delivery status
          await db.update(notificationDeliveries)
            .set({ 
              status: success ? NotificationDeliveryStatus.SENT : NotificationDeliveryStatus.FAILED,
              sentAt: new Date(),
              error: success ? null : 'Failed to send notification'
            })
            .where(eq(notificationDeliveries.id, delivery.id));
          
          return success;
        } catch (error) {
          // Update delivery status with error
          await db.update(notificationDeliveries)
            .set({ 
              status: NotificationDeliveryStatus.FAILED,
              error: error instanceof Error ? error.message : 'Unknown error'
            })
            .where(eq(notificationDeliveries.id, delivery.id));
          
          return false;
        }
      });
      
      const results = await Promise.all(deliveryPromises);
      
      // Return true if at least one channel was successful
      return results.some(result => result === true);
    } catch (error) {
      logger.error('Failed to send notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: options.userId,
      });
      return false;
    }
  }

  /**
   * Get user's notification preferences
   */
  async getUserNotificationPreferences(userId: number, tenantId?: number): Promise<NotificationPreference[]> {
    try {
      let query;
      
      if (tenantId !== undefined) {
        query = await db
          .select()
          .from(notificationPreferences)
          .where(
            and(
              eq(notificationPreferences.userId, userId),
              or(
                eq(notificationPreferences.tenantId, tenantId),
                isNull(notificationPreferences.tenantId)
              )
            )
          );
      } else {
        query = await db
          .select()
          .from(notificationPreferences)
          .where(eq(notificationPreferences.userId, userId));
      }
      
      return query;
    } catch (error) {
      logger.error('Error getting user notification preferences', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return [];
    }
  }

  /**
   * Check if a channel is enabled for a user based on preferences
   */
  private isChannelEnabledForUser(
    preferences: NotificationPreference[], 
    channel: NotificationChannel
  ): boolean {
    // If no preferences, default to enabled
    if (preferences.length === 0) {
      return true;
    }
    
    // Check if any preference has this channel enabled
    return preferences.some(pref => {
      if (!pref.enabled) {
        return false;
      }
      
      const channels = pref.channels as string[];
      return channels.includes(channel);
    });
  }

  /**
   * Send email notification
   */
  private async sendEmailNotification(userId: number, subject: string, content: string): Promise<boolean> {
    try {
      // Get user email
      const user = await db.query.users.findFirst({
        where: eq(db.query.users.id, userId),
      });
      
      if (!user || !user.email) {
        return false;
      }
      
      // Send email
      return await sendEmail({
        to: user.email,
        subject,
        text: content,
        html: content, // In a real app, you'd have HTML templates
      });
    } catch (error) {
      logger.error('Failed to send email notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      return false;
    }
  }

  /**
   * Send SMS notification
   */
  private async sendSMSNotification(userId: number, content: string): Promise<boolean> {
    try {
      // Get user's SMS device
      const smsDevice = await db.query.smsDevices.findFirst({
        where: and(
          eq(db.query.smsDevices.userId, userId),
          eq(db.query.smsDevices.verified, true)
        ),
      });
      
      if (!smsDevice || !smsDevice.phoneNumber) {
        return false;
      }
      
      // Send SMS
      return await sendSMS(smsDevice.phoneNumber, content);
    } catch (error) {
      logger.error('Failed to send SMS notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      return false;
    }
  }

  /**
   * Send push notification (placeholder)
   */
  private async sendPushNotification(userId: number, title: string, content: string): Promise<boolean> {
    try {
      // Get user's push notification devices
      const devices = await this.getUserPushDevices(userId);
      
      if (!devices || devices.length === 0) {
        logger.debug('No push notification devices found for user', { userId });
        return false;
      }
      
      // Send to each device
      const promises = devices.map(device => this.sendPushToDevice(device, title, content));
      const results = await Promise.all(promises);
      
      // Return true if at least one notification was sent successfully
      return results.some(result => result === true);
    } catch (error) {
      logger.error('Failed to send push notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      return false;
    }
  }
  
  /**
   * Get user's push notification devices
   */
  private async getUserPushDevices(userId: number): Promise<any[]> {
    try {
      // Query the database for user's push notification devices
      const devices = await db.select().from(notificationChannels)
        .where(
          and(
            eq(notificationChannels.userId, userId),
            eq(notificationChannels.type, 'push'),
            eq(notificationChannels.active, true)
          )
        );
      
      return devices;
    } catch (error) {
      logger.error('Failed to get user push devices', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      return [];
    }
  }
  
  /**
   * Send push notification to a specific device
   */
  private async sendPushToDevice(device: any, title: string, content: string): Promise<boolean> {
    try {
      // Extract device token and platform
      const { token, platform, metadata } = device;
      
      if (!token) {
        logger.warn('Push device has no token', { deviceId: device.id });
        return false;
      }
      
      // Prepare notification payload
      const payload = {
        title,
        body: content,
        data: {
          notificationType: 'app_notification',
          timestamp: new Date().toISOString(),
        },
      };
      
      // Send based on platform
      if (platform === 'ios') {
        return await this.sendApplePushNotification(token, payload);
      } else if (platform === 'android') {
        return await this.sendFirebasePushNotification(token, payload);
      } else if (platform === 'web') {
        return await this.sendWebPushNotification(token, payload);
      } else {
        logger.warn('Unknown push notification platform', { platform, deviceId: device.id });
        return false;
      }
    } catch (error) {
      logger.error('Failed to send push to device', {
        error: error instanceof Error ? error.message : 'Unknown error',
        deviceId: device?.id,
      });
      return false;
    }
  }
  
  /**
   * Send Apple Push Notification (iOS)
   */
  private async sendApplePushNotification(token: string, payload: any): Promise<boolean> {
    try {
      // Check if APNs credentials are configured
      const apnsKeyId = process.env.APNS_KEY_ID;
      const apnsTeamId = process.env.APNS_TEAM_ID;
      const apnsKeyPath = process.env.APNS_KEY_PATH;
      const apnsBundleId = process.env.APNS_BUNDLE_ID;
      
      if (!apnsKeyId || !apnsTeamId || !apnsKeyPath || !apnsBundleId) {
        logger.warn('APNs credentials not configured, cannot send iOS push notification');
        return false;
      }
      
      // In a real implementation, we would:
      // 1. Load the p8 key file
      // 2. Generate a JWT token for APNs authentication
      // 3. Send the notification to APNs
      
      // For now, log the attempt and return success
      logger.info('Apple push notification would be sent', {
        token: token.substring(0, 8) + '...',
        payload: {
          aps: {
            alert: {
              title: payload.title,
              body: payload.body
            },
            badge: 1,
            sound: 'default'
          },
          ...payload.data
        }
      });
      
      // In a real implementation, we would use something like this:
      // 
      // // Generate JWT token for APNs
      // const jwt = generateApnsJWT(apnsKeyId, apnsTeamId, apnsKeyPath);
      // 
      // // Prepare the request
      // const apnsPayload = JSON.stringify({
      //   aps: {
      //     alert: {
      //       title: payload.title,
      //       body: payload.body
      //     },
      //     badge: 1,
      //     sound: 'default'
      //   },
      //   ...payload.data
      // });
      // 
      // // Determine if we're using production or development APNs
      // const isProduction = process.env.NODE_ENV === 'production';
      // const apnsHost = isProduction 
      //   ? 'https://api.push.apple.com' 
      //   : 'https://api.sandbox.push.apple.com';
      // 
      // // Send the notification
      // const response = await fetch(
      //   `${apnsHost}/3/device/${token}`, 
      //   {
      //     method: 'POST',
      //     headers: {
      //       'Content-Type': 'application/json',
      //       'apns-topic': apnsBundleId,
      //       'apns-push-type': 'alert',
      //       'apns-priority': '10',
      //       'authorization': `bearer ${jwt}`
      //     },
      //     body: apnsPayload
      //   }
      // );
      // 
      // if (response.ok) {
      //   return true;
      // } else {
      //   const errorData = await response.json();
      //   logger.error('APNs error', { 
      //     status: response.status, 
      //     error: errorData 
      //   });
      //   return false;
      // }
      
      return true;
    } catch (error) {
      logger.error('Error sending Apple push notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        token: token.substring(0, 8) + '...'
      });
      return false;
    }
  }
  
  /**
   * Send Firebase Push Notification (Android)
   */
  private async sendFirebasePushNotification(token: string, payload: any): Promise<boolean> {
    try {
      // Check if Firebase credentials are configured in environment
      const fcmServerKey = process.env.FIREBASE_SERVER_KEY;
      if (!fcmServerKey) {
        logger.warn('Firebase Server Key not configured, cannot send push notification');
        return false;
      }
      
      // Prepare FCM payload
      const fcmPayload = {
        to: token,
        notification: {
          title: payload.title,
          body: payload.body,
          sound: 'default',
          badge: '1',
          click_action: 'OPEN_APP'
        },
        data: payload.data || {}
      };
      
      // Send to FCM
      const response = await fetch('https://fcm.googleapis.com/fcm/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `key=${fcmServerKey}`
        },
        body: JSON.stringify(fcmPayload)
      });
      
      // Parse response
      const responseData = await response.json() as { 
        success: number; 
        failure: number; 
        results?: Array<{ error?: string }> 
      };
      
      if (response.ok && responseData.success > 0) {
        logger.info('Firebase push notification sent successfully', {
          token: token.substring(0, 8) + '...',
          success: responseData.success
        });
        return true;
      } else {
        logger.error('Failed to send Firebase push notification', {
          token: token.substring(0, 8) + '...',
          status: response.status,
          failure: responseData.failure,
          errors: responseData.results
        });
        return false;
      }
    } catch (error) {
      logger.error('Error sending Firebase push notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        token: token.substring(0, 8) + '...'
      });
      return false;
    }
  }
  
  /**
   * Send Web Push Notification
   */
  private async sendWebPushNotification(subscription: string, payload: any): Promise<boolean> {
    try {
      // Check if web push is configured
      const webPushPublicKey = process.env.WEB_PUSH_PUBLIC_KEY;
      const webPushPrivateKey = process.env.WEB_PUSH_PRIVATE_KEY;
      
      if (!webPushPublicKey || !webPushPrivateKey) {
        logger.warn('Web Push keys not configured, cannot send web push notification');
        return false;
      }
      
      // Parse subscription string to JSON if needed
      let subscriptionObject;
      try {
        subscriptionObject = typeof subscription === 'string' ? JSON.parse(subscription) : subscription;
      } catch (error) {
        logger.error('Invalid web push subscription format', {
          error: error instanceof Error ? error.message : 'Unknown error'
        });
        return false;
      }
      
      // Validate subscription
      if (!subscriptionObject || !subscriptionObject.endpoint || !subscriptionObject.keys) {
        logger.error('Invalid web push subscription object', { subscription: subscriptionObject });
        return false;
      }
      
      // Prepare notification payload
      const notificationPayload = JSON.stringify({
        title: payload.title,
        body: payload.body,
        icon: payload.icon || '/img/notification-icon.png',
        badge: payload.badge || '/img/notification-badge.png',
        data: payload.data || {},
        actions: payload.actions || []
      });
      
      // This would typically use the web-push library
      // For now, log the attempt and return success
      logger.info('Web Push notification would be sent', {
        endpoint: subscriptionObject.endpoint.substring(0, 30) + '...',
        payload: notificationPayload
      });
      
      // In a real implementation, we would use the web-push library:
      // const webpush = require('web-push');
      // webpush.setVapidDetails(
      //   'mailto:example@example.com',
      //   webPushPublicKey,
      //   webPushPrivateKey
      // );
      // await webpush.sendNotification(subscriptionObject, notificationPayload);
      
      return true;
    } catch (error) {
      logger.error('Error sending Web Push notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        subscription: typeof subscription === 'string' ? 
          subscription.substring(0, 20) + '...' : 
          'object'
      });
      return false;
    }
  }

  /**
   * Send WebSocket notification
   */
  private sendWebSocketNotification(userId: number, notification: Notification): boolean {
    try {
      // Send notification via WebSocket
      webSocketManager.sendNotificationToUser(userId, {
        id: notification.id,
        title: notification.title,
        content: notification.content,
        type: notification.type,
        createdAt: notification.createdAt,
        metadata: notification.metadata,
      });
      
      return true;
    } catch (error) {
      logger.error('Failed to send WebSocket notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      return false;
    }
  }

  /**
   * Send notification to all users in a tenant
   */
  async sendTenantNotification(
    tenantId: number,
    title: string,
    content: string,
    type: NotificationType = NotificationType.INFO,
    channels: NotificationChannel[] = [NotificationChannel.IN_APP, NotificationChannel.WEBSOCKET]
  ): Promise<boolean> {
    try {
      // Get all users in the tenant
      const users = await db.select().from(db.query.users).where(
        eq(db.query.users.tenantId, tenantId)
      );
      
      if (users.length === 0) {
        return false;
      }
      
      // Send notification to each user
      const promises = users.map(user => 
        this.sendNotification({
          userId: user.id,
          tenantId,
          title,
          content,
          type,
          channels,
        })
      );
      
      const results = await Promise.all(promises);
      
      // Also send directly via WebSocket to all users in the tenant
      if (channels.includes(NotificationChannel.WEBSOCKET)) {
        webSocketManager.sendNotificationToTenant(tenantId, {
          title,
          content,
          type,
          createdAt: new Date(),
        });
      }
      
      // Return true if at least one notification was sent successfully
      return results.some(result => result === true);
    } catch (error) {
      logger.error('Failed to send tenant notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        tenantId,
      });
      return false;
    }
  }

  /**
   * Get user's notifications
   */
  async getUserNotifications(
    userId: number, 
    page = 1, 
    limit = 10, 
    status?: NotificationStatus,
    tenantId?: number
  ): Promise<{ notifications: Notification[], total: number }> {
    try {
      // Calculate offset
      const offset = (page - 1) * limit;
      
      // Build query
      let query;
      let countQuery;
      
      if (tenantId !== undefined) {
        if (status) {
          // Filter by userId, tenantId, and status
          query = db
            .select()
            .from(notifications)
            .where(
              and(
                eq(notifications.userId, userId),
                eq(notifications.status, status),
                or(
                  eq(notifications.tenantId, tenantId),
                  isNull(notifications.tenantId)
                )
              )
            )
            .orderBy(desc(notifications.createdAt))
            .limit(limit)
            .offset(offset);
          
          countQuery = db
            .select({ count: sql<number>`count(*)` })
            .from(notifications)
            .where(
              and(
                eq(notifications.userId, userId),
                eq(notifications.status, status),
                or(
                  eq(notifications.tenantId, tenantId),
                  isNull(notifications.tenantId)
                )
              )
            );
        } else {
          // Filter by userId and tenantId
          query = db
            .select()
            .from(notifications)
            .where(
              and(
                eq(notifications.userId, userId),
                or(
                  eq(notifications.tenantId, tenantId),
                  isNull(notifications.tenantId)
                )
              )
            )
            .orderBy(desc(notifications.createdAt))
            .limit(limit)
            .offset(offset);
          
          countQuery = db
            .select({ count: sql<number>`count(*)` })
            .from(notifications)
            .where(
              and(
                eq(notifications.userId, userId),
                or(
                  eq(notifications.tenantId, tenantId),
                  isNull(notifications.tenantId)
                )
              )
            );
        }
      } else {
        if (status) {
          // Filter by userId and status
          query = db
            .select()
            .from(notifications)
            .where(
              and(
                eq(notifications.userId, userId),
                eq(notifications.status, status)
              )
            )
            .orderBy(desc(notifications.createdAt))
            .limit(limit)
            .offset(offset);
          
          countQuery = db
            .select({ count: sql<number>`count(*)` })
            .from(notifications)
            .where(
              and(
                eq(notifications.userId, userId),
                eq(notifications.status, status)
              )
            );
        } else {
          // Filter by userId only
          query = db
            .select()
            .from(notifications)
            .where(eq(notifications.userId, userId))
            .orderBy(desc(notifications.createdAt))
            .limit(limit)
            .offset(offset);
          
          countQuery = db
            .select({ count: sql<number>`count(*)` })
            .from(notifications)
            .where(eq(notifications.userId, userId));
        }
      }
      
      // Execute queries
      const results = await query;
      const countResult = await countQuery;
      
      const total = countResult[0]?.count || 0;
      
      return {
        notifications: results,
        total,
      };
    } catch (error) {
      logger.error('Failed to get user notifications', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId,
      });
      
      return {
        notifications: [],
        total: 0,
      };
    }
  }

  /**
   * Mark notification as read
   */
  async markNotificationAsRead(id: number, userId: number, tenantId?: number): Promise<boolean> {
    try {
      let result;
      
      if (tenantId !== undefined) {
        result = await db
          .update(notifications)
          .set({
            status: NotificationStatus.READ,
            readAt: new Date(),
          })
          .where(
            and(
              eq(notifications.id, id),
              eq(notifications.userId, userId),
              or(
                eq(notifications.tenantId, tenantId),
                isNull(notifications.tenantId)
              )
            )
          )
          .returning();
      } else {
        result = await db
          .update(notifications)
          .set({
            status: NotificationStatus.READ,
            readAt: new Date(),
          })
          .where(
            and(
              eq(notifications.id, id),
              eq(notifications.userId, userId)
            )
          )
          .returning();
      }
      
      return result.length > 0;
    } catch (error) {
      logger.error('Failed to mark notification as read', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        id,
        userId,
        tenantId,
      });
      
      return false;
    }
  }

  /**
   * Mark all notifications as read
   */
  async markAllNotificationsAsRead(userId: number, tenantId?: number): Promise<boolean> {
    try {
      if (tenantId !== undefined) {
        await db
          .update(notifications)
          .set({
            status: NotificationStatus.READ,
            readAt: new Date(),
          })
          .where(
            and(
              eq(notifications.userId, userId),
              eq(notifications.status, NotificationStatus.UNREAD),
              or(
                eq(notifications.tenantId, tenantId),
                isNull(notifications.tenantId)
              )
            )
          );
      } else {
        await db
          .update(notifications)
          .set({
            status: NotificationStatus.READ,
            readAt: new Date(),
          })
          .where(
            and(
              eq(notifications.userId, userId),
              eq(notifications.status, NotificationStatus.UNREAD)
            )
          );
      }
      
      return true;
    } catch (error) {
      logger.error('Failed to mark all notifications as read', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId,
      });
      
      return false;
    }
  }

  /**
   * Delete notification
   */
  async deleteNotification(id: number, userId: number, tenantId?: number): Promise<boolean> {
    try {
      let result;
      
      if (tenantId !== undefined) {
        result = await db
          .delete(notifications)
          .where(
            and(
              eq(notifications.id, id),
              eq(notifications.userId, userId),
              or(
                eq(notifications.tenantId, tenantId),
                isNull(notifications.tenantId)
              )
            )
          )
          .returning();
      } else {
        result = await db
          .delete(notifications)
          .where(
            and(
              eq(notifications.id, id),
              eq(notifications.userId, userId)
            )
          )
          .returning();
      }
      
      return result.length > 0;
    } catch (error) {
      logger.error('Failed to delete notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        id,
        userId,
        tenantId,
      });
      
      return false;
    }
  }

  /**
   * Get notification templates
   */
  async getNotificationTemplates(
    tenantId?: number,
    page = 1,
    limit = 10
  ): Promise<{ templates: NotificationTemplate[], total: number }> {
    try {
      // Calculate offset
      const offset = (page - 1) * limit;
      
      let query;
      let countQuery;
      
      if (tenantId !== undefined) {
        // Get templates that are either system-wide (null tenantId) or specific to this tenant
        query = await db
          .select()
          .from(notificationTemplates)
          .where(
            or(
              eq(notificationTemplates.tenantId, tenantId),
              isNull(notificationTemplates.tenantId)
            )
          )
          .orderBy(desc(notificationTemplates.createdAt))
          .limit(limit)
          .offset(offset);
        
        countQuery = await db
          .select({ count: sql<number>`count(*)` })
          .from(notificationTemplates)
          .where(
            or(
              eq(notificationTemplates.tenantId, tenantId),
              isNull(notificationTemplates.tenantId)
            )
          );
      } else {
        // Get all templates
        query = await db
          .select()
          .from(notificationTemplates)
          .orderBy(desc(notificationTemplates.createdAt))
          .limit(limit)
          .offset(offset);
        
        countQuery = await db
          .select({ count: sql<number>`count(*)` })
          .from(notificationTemplates);
      }
      
      const total = countQuery[0]?.count || 0;
      
      return {
        templates: query,
        total,
      };
    } catch (error) {
      logger.error('Failed to get notification templates', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
      });
      
      return {
        templates: [],
        total: 0,
      };
    }
  }

  /**
   * Create notification template
   */
  async createNotificationTemplate(template: NewNotificationTemplate): Promise<NotificationTemplate | null> {
    try {
      const [newTemplate] = await db.insert(notificationTemplates)
        .values(template)
        .returning();
      
      return newTemplate || null;
    } catch (error) {
      logger.error('Failed to create notification template', {
        error: error instanceof Error ? error.message : 'Unknown error',
        template,
      });
      
      return null;
    }
  }

  /**
   * Update notification template
   */
  async updateNotificationTemplate(
    id: number, 
    template: Partial<NotificationTemplate>
  ): Promise<NotificationTemplate | null> {
    try {
      const [updatedTemplate] = await db.update(notificationTemplates)
        .set({
          ...template,
          updatedAt: new Date()
        })
        .where(eq(notificationTemplates.id, id))
        .returning();
      
      return updatedTemplate || null;
    } catch (error) {
      logger.error('Failed to update notification template', {
        error: error instanceof Error ? error.message : 'Unknown error',
        templateId: id,
      });
      
      return null;
    }
  }

  /**
   * Delete notification template
   */
  async deleteNotificationTemplate(id: number): Promise<boolean> {
    try {
      await db.delete(notificationTemplates)
        .where(eq(notificationTemplates.id, id));
      
      return true;
    } catch (error) {
      logger.error('Failed to delete notification template', {
        error: error instanceof Error ? error.message : 'Unknown error',
        templateId: id,
      });
      
      return false;
    }
  }

  /**
   * Get user's notification channels
   */
  async getUserNotificationChannels(userId: number): Promise<DbNotificationChannel[]> {
    try {
      return await db.select()
        .from(notificationChannels)
        .where(eq(notificationChannels.userId, userId));
    } catch (error) {
      logger.error('Failed to get user notification channels', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      return [];
    }
  }

  /**
   * Update notification preferences
   */
  async updateNotificationPreferences(
    userId: number,
    category: string,
    channels: string[],
    enabled: boolean,
    tenantId?: number
  ): Promise<NotificationPreference | null> {
    try {
      // Check if preference already exists
      let existingPrefs;
      
      if (tenantId !== undefined) {
        existingPrefs = await db
          .select()
          .from(notificationPreferences)
          .where(
            and(
              eq(notificationPreferences.userId, userId),
              eq(notificationPreferences.category, category),
              eq(notificationPreferences.tenantId, tenantId)
            )
          );
      } else {
        existingPrefs = await db
          .select()
          .from(notificationPreferences)
          .where(
            and(
              eq(notificationPreferences.userId, userId),
              eq(notificationPreferences.category, category)
            )
          );
      }
      
      if (existingPrefs.length > 0) {
        // Update existing preference
        const [updatedPref] = await db
          .update(notificationPreferences)
          .set({
            channels: channels as any,
            enabled,
            updatedAt: new Date()
          })
          .where(eq(notificationPreferences.id, existingPrefs[0].id))
          .returning();
        
        return updatedPref || null;
      } else {
        // Create new preference
        const [newPref] = await db
          .insert(notificationPreferences)
          .values({
            userId,
            tenantId,
            category,
            channels: channels as any,
            enabled,
          })
          .returning();
        
        return newPref || null;
      }
    } catch (error) {
      logger.error('Failed to update notification preferences', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        category,
        tenantId
      });
      return null;
    }
  }

  /**
   * Get unread notification count
   */
  async getUnreadNotificationCount(userId: number, tenantId?: number): Promise<number> {
    try {
      let result;
      
      if (tenantId !== undefined) {
        result = await db
          .select({ count: sql<number>`count(*)` })
          .from(notifications)
          .where(
            and(
              eq(notifications.userId, userId),
              eq(notifications.status, NotificationStatus.UNREAD),
              or(
                eq(notifications.tenantId, tenantId),
                isNull(notifications.tenantId)
              )
            )
          );
      } else {
        result = await db
          .select({ count: sql<number>`count(*)` })
          .from(notifications)
          .where(
            and(
              eq(notifications.userId, userId),
              eq(notifications.status, NotificationStatus.UNREAD)
            )
          );
      }
      
      return result[0]?.count || 0;
    } catch (error) {
      logger.error('Failed to get unread notification count', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId,
      });
      
      return 0;
    }
  }

  /**
   * Get WebSocket device by token
   */
  async getWebSocketDeviceByToken(deviceToken: string): Promise<NotificationWebsocketDevice | null> {
    try {
      const devices = await db.select()
        .from(notificationWebsocketDevices)
        .where(eq(notificationWebsocketDevices.deviceToken, deviceToken))
        .limit(1);
      
      return devices[0] || null;
    } catch (error) {
      logger.error('Failed to get WebSocket device by token', {
        error: error instanceof Error ? error.message : 'Unknown error',
        deviceToken,
      });
      
      return null;
    }
  }

  /**
   * Register WebSocket device
   */
  async registerWebSocketDevice(device: NewNotificationWebsocketDevice): Promise<NotificationWebsocketDevice | null> {
    try {
      const [newDevice] = await db.insert(notificationWebsocketDevices)
        .values(device)
        .returning();
      
      return newDevice || null;
    } catch (error) {
      logger.error('Failed to register WebSocket device', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: device.userId,
      });
      
      return null;
    }
  }

  /**
   * Update WebSocket device
   */
  async updateWebSocketDevice(
    id: number, 
    updates: Partial<NotificationWebsocketDevice>
  ): Promise<NotificationWebsocketDevice | null> {
    try {
      const [updatedDevice] = await db.update(notificationWebsocketDevices)
        .set({
          ...updates,
          updatedAt: new Date()
        })
        .where(eq(notificationWebsocketDevices.id, id))
        .returning();
      
      return updatedDevice || null;
    } catch (error) {
      logger.error('Failed to update WebSocket device', {
        error: error instanceof Error ? error.message : 'Unknown error',
        deviceId: id,
      });
      
      return null;
    }
  }

  /**
   * Unregister WebSocket device
   */
  async unregisterWebSocketDevice(deviceToken: string, userId: number): Promise<boolean> {
    try {
      await db.delete(notificationWebsocketDevices)
        .where(
          and(
            eq(notificationWebsocketDevices.deviceToken, deviceToken),
            eq(notificationWebsocketDevices.userId, userId)
          )
        );
      
      return true;
    } catch (error) {
      logger.error('Failed to unregister WebSocket device', {
        error: error instanceof Error ? error.message : 'Unknown error',
        deviceToken,
        userId,
      });
      
      return false;
    }
  }

  /**
   * Get user's WebSocket devices
   */
  async getUserWebSocketDevices(userId: number): Promise<NotificationWebsocketDevice[]> {
    try {
      return await db.select()
        .from(notificationWebsocketDevices)
        .where(eq(notificationWebsocketDevices.userId, userId));
    } catch (error) {
      logger.error('Failed to get user WebSocket devices', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      return [];
    }
  }

  /**
   * Clean up inactive WebSocket devices
   */
  async cleanupInactiveWebSocketDevices(olderThan: Date): Promise<number> {
    try {
      const result = await db.delete(notificationWebsocketDevices)
        .where(sql`${notificationWebsocketDevices.lastActiveAt} < ${olderThan}`)
        .returning({ id: notificationWebsocketDevices.id });
      
      return result.length;
    } catch (error) {
      logger.error('Failed to clean up inactive WebSocket devices', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      
      return 0;
    }
  }

  /**
   * Send a batch notification to multiple users
   */
  async sendBatchNotification(options: BatchNotificationOptions): Promise<{ success: number; failed: number }> {
    try {
      const results = {
        success: 0,
        failed: 0
      };

      // Process in batches of 50 to avoid overwhelming the system
      const batchSize = 50;
      const userIdBatches = [];
      
      for (let i = 0; i < options.userIds.length; i += batchSize) {
        userIdBatches.push(options.userIds.slice(i, i + batchSize));
      }

      for (const batchUserIds of userIdBatches) {
        const batchPromises = batchUserIds.map(userId => 
          this.sendNotification({
            userId,
            tenantId: options.tenantId,
            templateId: options.templateId,
            title: options.title,
            content: options.content,
            type: options.type,
            channels: options.channels,
            metadata: options.metadata,
            expiresAt: options.expiresAt
          })
        );

        const batchResults = await Promise.all(batchPromises);
        
        results.success += batchResults.filter(result => result === true).length;
        results.failed += batchResults.filter(result => result === false).length;
      }

      logger.info('Batch notification completed', {
        totalUsers: options.userIds.length,
        successCount: results.success,
        failedCount: results.failed
      });

      return results;
    } catch (error) {
      logger.error('Failed to send batch notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userCount: options.userIds.length
      });
      
      return {
        success: 0,
        failed: options.userIds.length
      };
    }
  }

  /**
   * Send notifications to users based on activity filters
   */
  async sendTargetedNotificationsByActivity(
    options: Omit<SendNotificationOptions, 'userId'>,
    activityFilter: UserActivityFilter
  ): Promise<{ success: number; failed: number; total: number }> {
    try {
      // Build query to find users based on activity filters
      let query = db.select().from(users);
      
      // Apply tenant filter if provided
      if (activityFilter.tenantId !== undefined) {
        query = query.innerJoin(
          userTenants,
          eq(users.id, userTenants.userId)
        ).where(eq(userTenants.tenantId, activityFilter.tenantId));
      }
      
      // Apply last active filters
      if (activityFilter.lastActiveAfter) {
        query = query.where(
          sql`${users.lastActiveAt} >= ${activityFilter.lastActiveAfter}`
        );
      }
      
      if (activityFilter.lastActiveBefore) {
        query = query.where(
          sql`${users.lastActiveAt} <= ${activityFilter.lastActiveBefore}`
        );
      }
      
      // Apply login filters
      if (activityFilter.hasLoggedInSince) {
        query = query.where(
          sql`${users.lastLoginAt} >= ${activityFilter.hasLoggedInSince}`
        );
      }
      
      if (activityFilter.hasNotLoggedInSince) {
        query = query.where(
          or(
            isNull(users.lastLoginAt),
            sql`${users.lastLoginAt} <= ${activityFilter.hasNotLoggedInSince}`
          )
        );
      }
      
      // Apply permission filter if provided
      if (activityFilter.withPermission) {
        query = query.innerJoin(
          userPermissions,
          eq(users.id, userPermissions.userId)
        ).innerJoin(
          permissions,
          eq(userPermissions.permissionId, permissions.id)
        ).where(
          eq(permissions.name, activityFilter.withPermission)
        );
      }
      
      // Apply role filter if provided
      if (activityFilter.withRole) {
        query = query.innerJoin(
          userRoles,
          eq(users.id, userRoles.userId)
        ).where(
          eq(userRoles.roleId, activityFilter.withRole)
        );
      }
      
      // Execute query to get filtered users
      const filteredUsers = await query;
      
      // Extract user IDs
      const userIds = filteredUsers.map(user => user.id);
      
      if (userIds.length === 0) {
        logger.info('No users match the activity filter criteria', { activityFilter });
        return { success: 0, failed: 0, total: 0 };
      }
      
      // Send batch notification to filtered users
      const result = await this.sendBatchNotification({
        ...options,
        userIds
      });
      
      logger.info('Sent targeted notifications based on user activity', {
        matchedUsers: userIds.length,
        successCount: result.success,
        failedCount: result.failed,
        activityFilter
      });
      
      return {
        ...result,
        total: userIds.length
      };
    } catch (error) {
      logger.error('Failed to send targeted notifications by activity', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        activityFilter
      });
      
      return {
        success: 0,
        failed: 0,
        total: 0
      };
    }
  }
}

// Export singleton instance
export const notificationService = NotificationService.getInstance(); 