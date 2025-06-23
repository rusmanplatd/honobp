import { eq, and, desc, isNull, sql, or, gt, lt } from 'drizzle-orm';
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
  userRoles,
  smsDevices
} from '../db/schema';
import { logger } from '../utils/observability';
import { sendEmail } from '../utils/email';
import { sendSMS } from '../utils/sms';
import { webSocketManager } from '../utils/websocket';
import * as webPushService from './web-push.service';
import { NotificationChannelType, NotificationType, BatchNotificationOptions } from '../types/notification';
import env from '../config/env';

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
  userId: string;
  tenantId?: string;
  templateId?: string;
  title: string;
  content: string;
  type: NotificationType;
  channels?: NotificationChannel[];
  metadata?: Record<string, any>;
  expiresAt?: Date;
}

export interface SendNotificationOptions {
  userId: string;
  tenantId?: string;
  templateId?: string;
  title: string;
  content: string;
  type: NotificationType;
  channels?: NotificationChannel[];
  metadata?: Record<string, any>;
  expiresAt?: Date;
}

export interface RenderTemplateOptions {
  templateId: string;
  data: Record<string, any>;
}

export interface BatchNotificationOptions {
  userIds: string[];
  tenantId?: string;
  templateId?: string;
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
  tenantId?: string;
  withPermission?: string;
  withRole?: string;
}

// Initialize the notification service
logger.info('Notification service initialized');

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
export async function createNotification(
  userId: string,
  title: string,
  message: string,
  type: NotificationType | string = NotificationType.INFO,
  data: Record<string, any> = {},
  sendPush: boolean = true
): Promise<string | null> {
  try {
    const [result] = await db.insert(notifications)
      .values({
        userId,
        title,
        content: message,
        message,
        type,
        status: 'unread',
        isRead: false,
        data,
        createdAt: new Date()
      })
      .returning({ id: notifications.id });
    
    const notificationId = result?.id;
    
    if (sendPush && notificationId) {
      try {
        await webPushService.sendNotificationToUser(userId, {
          title,
          body: message,
          data: {
            ...data,
            type
          }
        });
      } catch (error) {
        logger.error('Failed to send push notification', {
          error: error instanceof Error ? error.message : 'Unknown error',
          userId,
          notificationId
        });
      }
    }
    
    return notificationId || null;
  } catch (error) {
    logger.error('Failed to create notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    return null;
  }
}

/**
 * Get notifications for a user
 * 
 * @param userId User ID
 * @param limit Maximum number of notifications to retrieve
 * @param offset Offset for pagination
 * @returns Array of notifications
 */
export async function getUserNotifications(userId: string, limit = 100, offset = 0) {
  try {
    const result = await db.query.notifications.findMany({
      where: eq(notifications.userId, userId),
      orderBy: (notifications, { desc }) => [desc(notifications.createdAt)],
      limit,
      offset
    });
    
    return result;
  } catch (error) {
    logger.error('Failed to get user notifications', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    return [];
  }
}

/**
 * Get count of unread notifications for a user
 * 
 * @param userId User ID
 * @returns Count of unread notifications
 */
export async function getUnreadNotificationCount(userId: string): Promise<number> {
  try {
    const result = await db.query.notifications.findMany({
      where: and(
        eq(notifications.userId, userId),
        eq(notifications.isRead, false)
      ),
      columns: {
        id: true
      }
    });
    
    return result.length;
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
 * @param userId User ID
 * @returns Whether the operation was successful
 */
export async function markNotificationRead(notificationId: string, userId: string): Promise<boolean> {
  try {
    await db.update(notifications)
      .set({ 
        isRead: true, 
        status: 'read',
        readAt: new Date(),
        updatedAt: new Date()
      })
      .where(and(
        eq(notifications.id, notificationId),
        eq(notifications.userId, userId)
      ));
    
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
export async function markAllNotificationsRead(userId: string): Promise<boolean> {
  try {
    await db.update(notifications)
      .set({ 
        isRead: true, 
        status: 'read',
        readAt: new Date(),
        updatedAt: new Date()
      })
      .where(and(
        eq(notifications.userId, userId),
        eq(notifications.isRead, false)
      ));
    
    return true;
  } catch (error) {
    logger.error('Failed to mark all notifications as read', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    return false;
  }
}

/**
 * Delete a notification
 * 
 * @param notificationId Notification ID
 * @param userId User ID
 * @returns Whether the operation was successful
 */
export async function deleteNotification(notificationId: string, userId: string): Promise<boolean> {
  try {
    await db.delete(notifications)
      .where(and(
        eq(notifications.id, notificationId),
        eq(notifications.userId, userId)
      ));
    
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
export async function deleteAllNotifications(userId: string): Promise<number> {
  try {
    const result = await db
      .delete(notifications)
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
 * Create bulk notifications for multiple users
 */
export async function createBulkNotifications(
  userIds: string[],
  title: string,
  message: string,
  type: NotificationType | string = NotificationType.INFO,
  data: Record<string, any> = {},
  sendPush: boolean = true
): Promise<number> {
  try {
    if (userIds.length === 0) {
      return 0;
    }

    // Create notifications in database
    const now = new Date();
    
    // Process in smaller batches to avoid potential issues
    const batchSize = 50;
    let successCount = 0;
    
    for (let i = 0; i < userIds.length; i += batchSize) {
      const batch = userIds.slice(i, i + batchSize);
      const values = batch.map(userId => ({
        userId,
        title,
        content: message,
        message,
        type,
        status: 'unread',
        isRead: false,
        data,
        createdAt: now,
      }));
      
      try {
        await db.insert(notifications).values(values);
        successCount += batch.length;
      } catch (error) {
        logger.error('Failed to insert notification batch', {
          error: error instanceof Error ? error.message : 'Unknown error',
          batchIndex: i,
          batchSize: batch.length
        });
      }
    }

    // Send push notifications if enabled
    if (sendPush) {
      for (const userId of userIds) {
        try {
          await webPushService.sendNotificationToUser(userId, {
            title,
            body: message,
            data: {
              ...data,
              type
            }
          });
        } catch (error) {
          logger.error('Failed to send push notification', {
            error: error instanceof Error ? error.message : 'Unknown error',
            userId
          });
        }
      }
    }

    return successCount;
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
export async function sendNotification(options: SendNotificationOptions): Promise<boolean> {
  try {
    // Create in-app notification record
    const notification = await createNotification(options.userId, options.title, options.content, options.type as NotificationType, options.metadata || {}, options.channels?.includes(NotificationChannel.PUSH) || false);
    
    if (!notification) {
      return false;
    }

    // Determine which channels to use
    const channels = options.channels || [NotificationChannel.IN_APP];
    
    // Get user's notification preferences
    const preferences = await getUserNotificationPreferences(options.userId, options.tenantId);
    
    // Send through each channel
    const deliveryPromises = channels.map(async (channel) => {
      // Check if user has enabled this channel
      const isChannelEnabled = isChannelEnabledForUser(preferences, channel);
      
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
            success = await sendEmailNotification(options.userId, options.title, options.content);
            break;
          case NotificationChannel.SMS:
            success = await sendSMSNotification(options.userId, options.content);
            break;
          case NotificationChannel.PUSH:
            success = await sendPushNotification(options.userId, options.title, options.content);
            break;
          case NotificationChannel.WEBSOCKET:
            success = sendWebSocketNotification(options.userId, notification);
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
export async function getUserNotificationPreferences(userId: string, tenantId?: string): Promise<NotificationPreference[]> {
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
export function isChannelEnabledForUser(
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
 * Send an email notification to a user
 */
export async function sendEmailNotification(userId: string, title: string, content: string): Promise<boolean> {
  try {
    // Get user's email
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: {
        email: true
      }
    });
    
    if (!user || !user.email) {
      logger.error('Failed to send email notification: User not found or no email', { userId });
      return false;
    }
    
    // Send email
    await sendEmail({
      to: user.email,
      subject: title,
      text: content,
      html: content // In a real app, you'd have HTML templates
    });
    
    return true;
  } catch (error) {
    logger.error('Failed to send email notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    return false;
  }
}

/**
 * Send an SMS notification to a user
 */
export async function sendSMSNotification(userId: string, content: string): Promise<boolean> {
  try {
    // Get user's verified SMS device
    const smsDevice = await db.query.smsDevices.findFirst({
      where: and(
        eq(smsDevices.userId, userId),
        eq(smsDevices.verified, true)
      )
    });
    
    if (!smsDevice || !smsDevice.phoneNumber) {
      logger.error('Failed to send SMS notification: No verified SMS device found', { userId });
      return false;
    }
    
    // Send SMS
    await sendSMS(smsDevice.phoneNumber, content);
    
    return true;
  } catch (error) {
    logger.error('Failed to send SMS notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    return false;
  }
}

/**
 * Send push notification (placeholder)
 */
export async function sendPushNotification(userId: string, title: string, content: string): Promise<boolean> {
  try {
    // Get user's push notification devices
    const devices = await getUserPushDevices(userId);
    
    if (!devices || devices.length === 0) {
      logger.debug('No push notification devices found for user', { userId });
      return false;
    }
    
    // Send to each device
    const promises = devices.map(device => sendPushToDevice(device, title, content));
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
export async function getUserPushDevices(userId: string): Promise<any[]> {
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
export async function sendPushToDevice(device: any, title: string, content: string): Promise<boolean> {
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
      return await sendApplePushNotification(token, payload);
    } else if (platform === 'android') {
      return await sendFirebasePushNotification(token, payload);
    } else if (platform === 'web') {
      return await sendWebPushNotification(token, payload);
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
 * Generate JWT token for Apple Push Notification Service
 * @param keyId APNs Key ID
 * @param teamId Apple Developer Team ID
 * @param privateKey Private key content from p8 file
 * @returns JWT token for APNs authentication
 */
async function generateApnsJWT(keyId: string, teamId: string, privateKey: string): Promise<string> {
  try {
    // Create the JWT header
    const header = {
      alg: 'ES256',
      kid: keyId
    };
    
    // Create the JWT payload
    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: teamId,
      iat: now,
      exp: now + 3600 // Token valid for 1 hour
    };
    
    // Encode header and payload
    const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
      
    const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    
    // Create the signature base
    const signatureBase = `${encodedHeader}.${encodedPayload}`;
    
    // Import the private key
    const key = await crypto.subtle.importKey(
      'pkcs8',
      convertPEMToDER(privateKey),
      {
        name: 'ECDSA',
        namedCurve: 'P-256'
      },
      false,
      ['sign']
    );
    
    // Sign the JWT
    const signature = await crypto.subtle.sign(
      {
        name: 'ECDSA',
        hash: { name: 'SHA-256' }
      },
      key,
      new TextEncoder().encode(signatureBase)
    );
    
    // Encode the signature
    const encodedSignature = Buffer.from(signature)
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    
    // Return the complete JWT
    return `${signatureBase}.${encodedSignature}`;
  } catch (error) {
    logger.error('Error generating APNs JWT', {
      error: error instanceof Error ? error.message : 'Unknown error',
      keyId,
      teamId
    });
    throw error;
  }
}

/**
 * Convert PEM format private key to DER format
 * @param pem PEM format private key
 * @returns DER format as ArrayBuffer
 */
function convertPEMToDER(pem: string): ArrayBuffer {
  // Remove header, footer and newlines
  const base64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\n/g, '');
  
  // Convert base64 to binary
  const binary = Buffer.from(base64, 'base64');
  
  // Return as ArrayBuffer
  return binary.buffer.slice(
    binary.byteOffset,
    binary.byteOffset + binary.byteLength
  );
}

/**
 * Send Apple Push Notification
 */
export async function sendApplePushNotification(token: string, payload: any): Promise<boolean> {
  try {
    // Check if APNs credentials are configured
    const apnsKeyId = env.APNS_KEY_ID;
    const apnsTeamId = env.APNS_TEAM_ID;
    const apnsKeyPath = env.APNS_KEY_PATH;
    const apnsBundleId = env.APNS_BUNDLE_ID;
    
    if (!apnsKeyId || !apnsTeamId || !apnsKeyPath || !apnsBundleId) {
      logger.warn('APNs credentials not configured, cannot send iOS push notification');
      return false;
    }
    
    // Implementation for Apple Push Notification Service (APNs)
    try {
      // 1. Load the p8 key file
      const keyFilePath = apnsKeyPath;
      const keyData = await Bun.file(keyFilePath).text();
      
      // 2. Generate JWT token for APNs authentication
      const jwt = await generateApnsJWT(apnsKeyId, apnsTeamId, keyData);
      
      // 3. Prepare the notification payload
      const apnsPayload = JSON.stringify({
        aps: {
          alert: {
            title: payload.title,
            body: payload.body
          },
          badge: payload.badge || 1,
          sound: payload.sound || 'default',
          'content-available': payload.contentAvailable || 0,
          'mutable-content': payload.mutableContent || 0
        },
        ...payload.data
      });
      
      // 4. Determine if we're using production or development APNs
      const isProduction = env.NODE_ENV === 'production';
      const apnsHost = isProduction 
        ? 'https://api.push.apple.com' 
        : 'https://api.sandbox.push.apple.com';
      
      // 5. Send the notification
      const response = await fetch(
        `${apnsHost}/3/device/${token}`, 
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apns-topic': apnsBundleId,
            'apns-push-type': 'alert',
            'apns-priority': '10',
            'authorization': `bearer ${jwt}`
          },
          body: apnsPayload
        }
      );
      
      // 6. Handle the response
      if (response.ok) {
        logger.info('Apple push notification sent successfully', {
          token: token.substring(0, 8) + '...'
        });
        return true;
      } else {
        const errorData = await response.json();
        logger.error('APNs error', { 
          status: response.status, 
          error: errorData 
        });
        return false;
      }
    } catch (error) {
      logger.error('Error generating APNs JWT or sending notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        token: token.substring(0, 8) + '...'
      });
      return false;
    }
    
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
export async function sendFirebasePushNotification(token: string, payload: any): Promise<boolean> {
  try {
    // Check if Firebase credentials are configured in environment
    const fcmServerKey = env.FIREBASE_SERVER_KEY;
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
export async function sendWebPushNotification(subscription: string, payload: any): Promise<boolean> {
  try {
    // Check if web push is configured
    const webPushPublicKey = env.WEB_PUSH_PUBLIC_KEY;
    const webPushPrivateKey = env.WEB_PUSH_PRIVATE_KEY;
    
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
    
    // Import the web-push library dynamically
    const webpush = await import('web-push');
    
    // Set VAPID details for web push
    const contactEmail = env.WEB_PUSH_CONTACT_EMAIL || 'admin@example.com';
    webpush.setVapidDetails(
      `mailto:${contactEmail}`,
      webPushPublicKey,
      webPushPrivateKey
    );
    
    // Send the notification
    try {
      const result = await webpush.sendNotification(
        subscriptionObject,
        notificationPayload
      );
      
      logger.info('Web Push notification sent successfully', {
        endpoint: subscriptionObject.endpoint.substring(0, 30) + '...',
        statusCode: result.statusCode
      });
      
      return true;
    } catch (error) {
      logger.error('Failed to send Web Push notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        endpoint: subscriptionObject.endpoint.substring(0, 30) + '...'
      });
      
      // Check if subscription is expired or invalid
      if (error instanceof Error && 
          (error.message.includes('410') || error.message.includes('404'))) {
        logger.info('Removing expired or invalid web push subscription', {
          endpoint: subscriptionObject.endpoint.substring(0, 30) + '...'
        });
        
        try {
          // Import web-push service dynamically to avoid circular dependencies
          const webPushService = await import('./web-push.service');
          
          // Remove the expired subscription from database
          const removed = await webPushService.removeSubscription(subscriptionObject.endpoint);
          
          if (removed) {
            logger.info('Successfully removed expired web push subscription', {
              endpoint: subscriptionObject.endpoint.substring(0, 30) + '...'
            });
          } else {
            logger.warn('Failed to remove expired web push subscription - not found', {
              endpoint: subscriptionObject.endpoint.substring(0, 30) + '...'
            });
          }
        } catch (removalError) {
          logger.error('Error removing expired web push subscription', {
            error: removalError instanceof Error ? removalError.message : 'Unknown error',
            endpoint: subscriptionObject.endpoint.substring(0, 30) + '...'
          });
        }
      }
      
      return false;
    }
    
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
export function sendWebSocketNotification(userId: string, notification: Notification): boolean {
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
export async function sendTenantNotification(
  tenantId: string,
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
      sendNotification({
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
 * Get user notifications with pagination
 * 
 * @param userId User ID
 * @param page Page number
 * @param limit Items per page
 * @param status Filter by status
 * @param tenantId Filter by tenant ID
 * @returns Notifications and total count
 */
export async function getUserNotifications(
  userId: string, 
  page = 1, 
  limit = 10, 
  status?: NotificationStatus,
  tenantId?: string
): Promise<{ notifications: Notification[], total: number }> {
  try {
    // Calculate offset
    const offset = (page - 1) * limit;
    
    // Build query
    let query = db.select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(limit)
      .offset(offset);
    
    // Add status filter if provided
    if (status) {
      query = query.where(eq(notifications.status, status));
    }
    
    // Add tenant filter if provided
    if (tenantId !== undefined) {
      query = query.where(eq(notifications.tenantId, tenantId));
    }
    
    // Execute query
    const results = await query;
    
    // Get total count
    const countQuery = db
      .select({ count: sql<number>`count(*)` })
      .from(notifications)
      .where(eq(notifications.userId, userId));
    
    // Add status filter to count query if provided
    if (status) {
      countQuery.where(eq(notifications.status, status));
    }
    
    // Add tenant filter to count query if provided
    if (tenantId !== undefined) {
      countQuery.where(eq(notifications.tenantId, tenantId));
    }
    
    const countResult = await countQuery;
    const total = countResult[0]?.count || 0;
    
    return { notifications: results, total };
  } catch (error) {
    logger.error('Failed to get user notifications', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId,
      page,
      limit,
      status,
      tenantId
    });
    return { notifications: [], total: 0 };
  }
}

/**
 * Mark notification as read
 */
export async function markNotificationAsRead(id: string, userId: string, tenantId?: string): Promise<boolean> {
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
export async function markAllNotificationsAsRead(userId: string, tenantId?: string): Promise<boolean> {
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
export async function deleteNotification(id: string, userId: string, tenantId?: string): Promise<boolean> {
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
 * Get notification templates for a tenant
 * 
 * @param tenantId Tenant ID
 * @param page Page number
 * @param limit Items per page
 * @returns Templates and total count
 */
export async function getNotificationTemplates(
  tenantId?: string,
  page = 1,
  limit = 10
): Promise<{ templates: NotificationTemplate[], total: number }> {
  try {
    // Calculate offset
    const offset = (page - 1) * limit;
    
    // Build query
    let query = db.select()
      .from(notificationTemplates)
      .limit(limit)
      .offset(offset)
      .orderBy(desc(notificationTemplates.createdAt));
    
    // Add tenant filter if provided
    if (tenantId !== undefined) {
      query = query.where(
        or(
          eq(notificationTemplates.tenantId, tenantId),
          isNull(notificationTemplates.tenantId)
        )
      );
    }
    
    // Execute query
    const templates = await query;
    
    // Count total
    const countQuery = db
      .select({ count: sql<number>`count(*)` })
      .from(notificationTemplates);
    
    // Add tenant filter to count query if provided
    if (tenantId !== undefined) {
      countQuery.where(
        or(
          eq(notificationTemplates.tenantId, tenantId),
          isNull(notificationTemplates.tenantId)
        )
      );
    }
    
    const countResult = await countQuery;
    const total = countResult[0]?.count || 0;
    
    return { templates, total };
  } catch (error) {
    logger.error('Failed to get notification templates', {
      error: error instanceof Error ? error.message : 'Unknown error',
      tenantId
    });
    return { templates: [], total: 0 };
  }
}

/**
 * Create notification template
 */
export async function createNotificationTemplate(template: NewNotificationTemplate): Promise<NotificationTemplate | null> {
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
export async function updateNotificationTemplate(
  id: string, 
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
export async function deleteNotificationTemplate(id: string): Promise<boolean> {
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
export async function getUserNotificationChannels(userId: string): Promise<DbNotificationChannel[]> {
  try {
    const result = await db.query.notificationChannels.findMany({
      where: and(
        eq(notificationChannels.userId, userId),
        eq(notificationChannels.enabled, true)
      )
    });
    
    return result;
  } catch (error) {
    logger.error('Failed to get user notification channels', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    
    return [];
  }
}

/**
 * Update notification preferences
 */
export async function updateNotificationPreferences(
  userId: string,
  category: string,
  channels: string[],
  enabled: boolean,
  tenantId?: string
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
export async function getUnreadNotificationCount(userId: string, tenantId?: string): Promise<number> {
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
export async function getWebSocketDeviceByToken(deviceToken: string): Promise<NotificationWebsocketDevice | null> {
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
export async function registerWebSocketDevice(device: NewNotificationWebsocketDevice): Promise<NotificationWebsocketDevice | null> {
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
export async function updateWebSocketDevice(
  id: string, 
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
export async function unregisterWebSocketDevice(deviceToken: string, userId: string): Promise<boolean> {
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
export async function getUserWebSocketDevices(userId: string): Promise<NotificationWebsocketDevice[]> {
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
export async function cleanupInactiveWebSocketDevices(olderThan: Date): Promise<number> {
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
 * Send batch notification to multiple users
 */
export async function sendBatchNotification(options: BatchNotificationOptions): Promise<{ success: number; failed: number }> {
  try {
    const { userIds, title, content, type, channels = [NotificationChannelType.IN_APP], metadata = {}, tenantId, templateId, expiresAt } = options;
    
    if (userIds.length === 0) {
      return { success: 0, failed: 0 };
    }
    
    // Create notifications for all users
    const batchSize = 50;
    let successCount = 0;
    
    // Process in batches
    for (let i = 0; i < userIds.length; i += batchSize) {
      const batch = userIds.slice(i, i + batchSize);
      const notificationValues = batch.map(userId => ({
        userId,
        title,
        content,
        message: content,
        type,
        status: 'unread',
        isRead: false,
        data: metadata,
        tenantId,
        templateId,
        expiresAt,
        createdAt: new Date(),
      }));
      
      try {
        await db.insert(notifications).values(notificationValues);
        successCount += batch.length;
      } catch (error) {
        logger.error('Failed to insert notification batch', {
          error: error instanceof Error ? error.message : 'Unknown error',
          batchIndex: i,
          batchSize: batch.length
        });
      }
    }
    
    // Send via selected channels
    if (channels.includes(NotificationChannelType.WEBSOCKET)) {
      // Send via WebSocket
      for (const userId of userIds) {
        try {
          const userNotification = {
            id: generateTempId(), // Generate a temporary ID
            userId,
            title,
            content,
            type,
            createdAt: new Date(),
            isRead: false
          };
          webSocketManager.sendToUser(userId, 'notification', userNotification);
        } catch (error) {
          logger.error('Failed to send WebSocket notification', {
            error: error instanceof Error ? error.message : 'Unknown error',
            userId
          });
        }
      }
    }
    
    if (channels.includes(NotificationChannelType.EMAIL)) {
      // Send email notifications (in background)
      for (const userId of userIds) {
        sendEmailNotification(userId, title, content).catch(error => {
          logger.error('Failed to send email notification', {
            error: error instanceof Error ? error.message : 'Unknown error',
            userId
          });
        });
      }
    }
    
    if (channels.includes(NotificationChannelType.PUSH)) {
      // Send push notifications (in background)
      for (const userId of userIds) {
        webPushService.sendNotificationToUser(userId, {
          title,
          body: content,
          data: metadata
        }).catch(error => {
          logger.error('Failed to send push notification', {
            error: error instanceof Error ? error.message : 'Unknown error',
            userId
          });
        });
      }
    }
    
    return {
      success: successCount,
      failed: userIds.length - successCount
    };
  } catch (error) {
    logger.error('Failed to send batch notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userCount: options.userIds.length
    });
    return { success: 0, failed: options.userIds.length };
  }
}

/**
 * Generate a temporary ID for WebSocket notifications
 */
function generateTempId(): string {
  return `temp_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
}

/**
 * Send email notification to a user
 */
async function sendEmailNotification(userId: string, title: string, content: string): Promise<boolean> {
  try {
    // Get user email
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: {
        email: true,
        name: true
      }
    });
    
    if (!user || !user.email) {
      logger.warn('Failed to send email notification - user not found or no email', { userId });
      return false;
    }
    
    // Get email configuration from environment
    const smtpHost = env.SMTP_HOST;
    const smtpPort = parseInt(env.SMTP_PORT || '587', 10);
    const smtpUser = env.SMTP_USER;
    const smtpPass = env.SMTP_PASS;
    const fromEmail = env.EMAIL_FROM || 'notifications@example.com';
    const fromName = env.EMAIL_FROM_NAME || 'Notification System';
    
    // Check if email is configured
    if (!smtpHost || !smtpUser || !smtpPass) {
      logger.warn('Email sending not configured, skipping actual delivery', {
        to: user.email,
        title
      });
      return true; // Return success to avoid breaking notification flow
    }
    
    try {
      // Import nodemailer dynamically
      const nodemailer = await import('nodemailer');
      
      // Create transporter
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass
        }
      });
      
      // Send email
      const info = await transporter.sendMail({
        from: `"${fromName}" <${fromEmail}>`,
        to: user.email,
        subject: title,
        text: content,
        html: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333;">${title}</h2>
          <div style="padding: 20px; border: 1px solid #ddd; border-radius: 5px;">
            ${content}
          </div>
          <p style="color: #666; font-size: 12px; margin-top: 20px;">
            This is an automated notification. Please do not reply to this email.
          </p>
        </div>`
      });
      
      logger.info('Email notification sent successfully', {
        to: user.email,
        messageId: info.messageId
      });
      
      return true;
    } catch (error) {
      logger.error('Failed to send email notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        to: user.email
      });
      return false;
    }
    
    return true;
  } catch (error) {
    logger.error('Failed to send email notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId
    });
    return false;
  }
}

/**
 * Send targeted notifications based on user activity filters
 */
export async function sendTargetedNotificationsByActivity(
  options: Omit<SendNotificationOptions, 'userId'>,
  activityFilter: UserActivityFilter
): Promise<{ success: number; failed: number; total: number }> {
  try {
    // Build query to find matching users
    let query = db.select({ id: users.id })
      .from(users)
      .where(eq(users.active, true));
    
    // Apply activity filters
    if (activityFilter.lastActiveAfter) {
      query = query.where(gt(users.lastActiveAt, activityFilter.lastActiveAfter));
    }
    
    if (activityFilter.lastActiveBefore) {
      query = query.where(lt(users.lastActiveAt, activityFilter.lastActiveBefore));
    }
    
    if (activityFilter.hasLoggedInSince) {
      query = query.where(gt(users.lastLoginAt, activityFilter.hasLoggedInSince));
    }
    
    if (activityFilter.hasNotLoggedInSince) {
      query = query.where(
        or(
          lt(users.lastLoginAt, activityFilter.hasNotLoggedInSince),
          isNull(users.lastLoginAt)
        )
      );
    }
    
    // Apply tenant filter
    if (activityFilter.tenantId) {
      query = query.innerJoin(
        userTenants,
        and(
          eq(users.id, userTenants.userId),
          eq(userTenants.tenantId, activityFilter.tenantId)
        )
      );
    }
    
    // Apply permission filter
    if (activityFilter.withPermission) {
      query = query.innerJoin(
        userPermissions,
        eq(users.id, userPermissions.userId)
      ).innerJoin(
        permissions,
        and(
          eq(userPermissions.permissionId, permissions.id),
          eq(permissions.name, activityFilter.withPermission)
        )
      );
    }
    
    // Apply role filter
    if (activityFilter.withRole) {
      query = query.innerJoin(
        userRoles,
        eq(users.id, userRoles.userId)
      ).where(eq(userRoles.roleId, activityFilter.withRole));
    }
    
    // Execute query to get user IDs
    const matchingUsers = await query;
    const userIds = matchingUsers.map(user => user.id);
    
    if (userIds.length === 0) {
      return { success: 0, failed: 0, total: 0 };
    }
    
    // Send notifications to all matching users
    const result = await sendBatchNotification({
      userIds,
      title: options.title,
      content: options.content,
      type: options.type,
      channels: options.channels,
      metadata: options.metadata,
      tenantId: options.tenantId,
      templateId: options.templateId,
      expiresAt: options.expiresAt
    });
    
    return {
      ...result,
      total: userIds.length
    };
  } catch (error) {
    logger.error('Failed to send targeted notifications', {
      error: error instanceof Error ? error.message : 'Unknown error',
      activityFilter
    });
    return { success: 0, failed: 0, total: 0 };
  }
}

/**
 * Enable or disable a notification channel for a user
 */
export async function setNotificationChannelEnabled(
  userId: string,
  channel: string,
  enabled: boolean
): Promise<boolean> {
  try {
    // Check if channel exists
    const existingChannel = await db.query.notificationChannels.findFirst({
      where: and(
        eq(notificationChannels.userId, userId),
        eq(notificationChannels.channel, channel)
      )
    });
    
    if (existingChannel) {
      // Update existing channel
      await db.update(notificationChannels)
        .set({ 
          enabled,
          updatedAt: new Date()
        })
        .where(eq(notificationChannels.id, existingChannel.id));
    } else {
      // Create new channel
      await db.insert(notificationChannels)
        .values({
          userId,
          channel,
          enabled,
          createdAt: new Date(),
          updatedAt: new Date()
        });
    }
    
    return true;
  } catch (error) {
    logger.error('Failed to set notification channel enabled status', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId,
      channel,
      enabled
    });
    return false;
  }
} 