import { eq, and, desc, isNull, sql } from 'drizzle-orm';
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
  type NewNotificationWebsocketDevice
} from '../db/schema';
import { logger } from '../utils/observability';
import { sendEmail } from '../utils/email';
import { sendSMS } from '../utils/sms';
import { webSocketManager } from '../utils/websocket';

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

export class NotificationService {
  /**
   * Create a notification
   */
  async createNotification(options: CreateNotificationOptions): Promise<Notification | null> {
    try {
      const [notification] = await db.insert(notifications).values({
        userId: options.userId,
        tenantId: options.tenantId,
        templateId: options.templateId,
        title: options.title,
        content: options.content,
        type: options.type,
        status: NotificationStatus.UNREAD,
        metadata: options.metadata ? JSON.stringify(options.metadata) : '{}',
        expiresAt: options.expiresAt,
      }).returning();

      return notification || null;
    } catch (error) {
      logger.error('Failed to create notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: options.userId,
      });
      return null;
    }
  }

  /**
   * Send a notification through multiple channels
   */
  async sendNotification(options: SendNotificationOptions): Promise<boolean> {
    try {
      // Create in-app notification record
      const notification = await this.createNotification(options);
      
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
      let query = db.select().from(notificationPreferences)
        .where(eq(notificationPreferences.userId, userId));
      
      // Add tenant filter if provided
      if (tenantId !== undefined) {
        query = query.where(eq(notificationPreferences.tenantId, tenantId));
      }
      
      return await query;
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
    // This would be implemented with a push notification service
    // For now, just log and return true
    logger.info('Would send push notification', {
      userId,
      title,
      content,
    });
    
    return true;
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
      let query = db.select().from(notifications)
        .where(eq(notifications.userId, userId))
        .orderBy(desc(notifications.createdAt))
        .limit(limit)
        .offset(offset);
      
      // Add status filter if provided
      if (status) {
        query = query.where(eq(notifications.status, status));
      }
      
      // Add tenant filter if provided
      if (tenantId) {
        query = query.where(eq(notifications.tenantId, tenantId));
      }
      
      // Execute query
      const results = await query;
      
      // Get total count
      let countQuery = db.select({ count: sql<number>`count(*)` })
        .from(notifications)
        .where(eq(notifications.userId, userId));
      
      // Add status filter to count query if provided
      if (status) {
        countQuery = countQuery.where(eq(notifications.status, status));
      }
      
      // Add tenant filter to count query if provided
      if (tenantId) {
        countQuery = countQuery.where(eq(notifications.tenantId, tenantId));
      }
      
      const countResult = await countQuery;
      const total = countResult[0]?.count || 0;
      
      return {
        notifications: results,
        total,
      };
    } catch (error) {
      logger.error('Failed to get user notifications', {
        error: error instanceof Error ? error.message : 'Unknown error',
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
      let query = db.update(notifications)
        .set({
          status: NotificationStatus.READ,
          readAt: new Date(),
        })
        .where(
          and(
            eq(notifications.id, id),
            eq(notifications.userId, userId)
          )
        );
      
      // Add tenant filter if provided
      if (tenantId !== undefined) {
        query = query.where(eq(notifications.tenantId, tenantId));
      }
      
      const result = await query.returning();
      return result.length > 0;
    } catch (error) {
      logger.error('Failed to mark notification as read', {
        error: error instanceof Error ? error.message : 'Unknown error',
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
      let query = db.update(notifications)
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
      
      // Add tenant filter if provided
      if (tenantId !== undefined) {
        query = query.where(eq(notifications.tenantId, tenantId));
      }
      
      await query;
      return true;
    } catch (error) {
      logger.error('Failed to mark all notifications as read', {
        error: error instanceof Error ? error.message : 'Unknown error',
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
      let query = db.delete(notifications)
        .where(
          and(
            eq(notifications.id, id),
            eq(notifications.userId, userId)
          )
        );
      
      // Add tenant filter if provided
      if (tenantId !== undefined) {
        query = query.where(eq(notifications.tenantId, tenantId));
      }
      
      const result = await query.returning();
      return result.length > 0;
    } catch (error) {
      logger.error('Failed to delete notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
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
      
      // Build query
      let query = db.select().from(notificationTemplates)
        .orderBy(desc(notificationTemplates.createdAt))
        .limit(limit)
        .offset(offset);
      
      // Add tenant filter
      if (tenantId !== undefined) {
        // Get templates that are either system-wide (null tenantId) or specific to this tenant
        query = query.where(
          sql`${notificationTemplates.tenantId} IS NULL OR ${notificationTemplates.tenantId} = ${tenantId}`
        );
      }
      
      // Execute query
      const results = await query;
      
      // Get total count
      let countQuery = db.select({ count: sql<number>`count(*)` })
        .from(notificationTemplates);
      
      // Add tenant filter to count query
      if (tenantId !== undefined) {
        countQuery = countQuery.where(
          sql`${notificationTemplates.tenantId} IS NULL OR ${notificationTemplates.tenantId} = ${tenantId}`
        );
      }
      
      const countResult = await countQuery;
      const total = countResult[0]?.count || 0;
      
      return {
        templates: results,
        total,
      };
    } catch (error) {
      logger.error('Failed to get notification templates', {
        error: error instanceof Error ? error.message : 'Unknown error',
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
      let query = db.select().from(notificationPreferences)
        .where(
          and(
            eq(notificationPreferences.userId, userId),
            eq(notificationPreferences.category, category)
          )
        );
      
      // Add tenant filter if provided
      if (tenantId !== undefined) {
        query = query.where(eq(notificationPreferences.tenantId, tenantId));
      }
      
      const existingPrefs = await query;
      
      if (existingPrefs.length > 0) {
        // Update existing preference
        const [updatedPref] = await db.update(notificationPreferences)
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
        const [newPref] = await db.insert(notificationPreferences)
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
      let query = db.select({ count: sql<number>`count(*)` })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, userId),
            eq(notifications.status, NotificationStatus.UNREAD)
          )
        );
      
      // Add tenant filter if provided
      if (tenantId !== undefined) {
        query = query.where(eq(notifications.tenantId, tenantId));
      }
      
      const result = await query;
      return result[0]?.count || 0;
    } catch (error) {
      logger.error('Failed to get unread notification count', {
        error: error instanceof Error ? error.message : 'Unknown error',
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
} 