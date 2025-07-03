import type { Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import * as notificationService from '../services/notification.service';
import { NotificationChannel, notificationAnalytics } from '../services/notification.service';
import { NotificationType, NotificationStatus } from '../types/notification';
import { logger } from '../utils/observability';
import { getTenantId } from '../utils/tenantUtils';
import { errorResponseSchema, validateRequest } from '../utils/validator';
import { getUserFromContext } from '../utils/requestUtils';
import { NotificationSchema, NotificationChannelSchema, NotificationPreferenceSchema, ErrorSchema, PaginationSchema } from '../utils/openapi';
import { createNotificationSchema, updateNotificationPreferencesSchema, createTemplateSchema, updateTemplateSchema, websocketDeviceSchema, notificationSchema, notificationListResponseSchema, notificationCountResponseSchema, unreadCountResponseSchema, successResponseSchema, notificationPreferenceSchema, notificationPreferenceResponseSchema, updateNotificationPreferenceSchema, createTenantNotificationSchema, notificationIdSchema, paginationSchema, getUserNotificationsQuerySchema, batchNotificationRequestSchema, targetedNotificationRequestSchema, targetedNotificationResponseSchema, batchNotificationResponseSchema, analyticsTimeRangeSchema, analyticsFiltersSchema, recordEventSchema, analyticsDashboardResponseSchema, analyticsReportResponseSchema, realTimeMetricsResponseSchema, insightsResponseSchema } from '../schemas/notification.schema';

// Get current user ID from the context
function getCurrentUserId(c: Context): string | null {
  const user = getUserFromContext(c);
  return user?.id || null;
}

// Get user's notifications
export const getUserNotifications = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return c.json({
        success: false,
        message: 'Unauthorized'
      }, 401);
    }

    const { limit, offset, includeRead } = c.req.valid('query');
    
    // Get notifications
    const { notifications, total } = await notificationService.getUserNotifications(
      user.id,
      parseInt(limit || '10'),
      parseInt(offset || '0'),
      includeRead === 'true'
    );

    // Get unread count
    const unreadCount = await notificationService.getUnreadNotificationCount(user.id);
    
    return c.json({
      success: true,
      data: {
        notifications,
        total,
        unreadCount,
        pagination: {
          limit: parseInt(limit || '10'),
          offset: parseInt(offset || '0'),
          includeRead: includeRead === 'true',
        },
      },
    });
  } catch (error) {
    logger.error('Error getting user notifications', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: 'Failed to get notifications',
    }, 500);
  }
};

// Get unread notification count
export const getUnreadCount = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return c.json({
        success: false,
        message: 'Unauthorized'
      }, 401);
    }
    
    const unreadCount = await notificationService.getUnreadCount(user.id);
    
    return c.json({
      success: true,
      data: {
        unreadCount
      }
    });
  } catch (error) {
    logger.error('Error getting unread notification count', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({
      success: false,
      message: 'Failed to get unread notification count'
    }, 500);
  }
};

// Mark notification as read
export const markAsRead = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return c.json({
        success: false,
        message: 'Unauthorized'
      }, 401);
    }
    
    const { id } = c.req.valid('param');
    
    const success = await notificationService.markAsRead(id, user.id);
    
    if (!success) {
      return c.json({
        success: false,
        message: 'Failed to mark notification as read'
      }, 404);
    }
    
    return c.json({
      success: true,
      message: 'Notification marked as read'
    });
  } catch (error) {
    logger.error('Error marking notification as read', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({
      success: false,
      message: 'Failed to mark notification as read'
    }, 500);
  }
};

// Mark all notifications as read
export const markAllAsRead = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return c.json({
        success: false,
        message: 'Unauthorized'
      }, 401);
    }
    
    const count = await notificationService.markAllAsRead(user.id);
    
    return c.json({
      success: true,
      message: `Marked ${count} notifications as read`,
      data: {
        count
      }
    });
  } catch (error) {
    logger.error('Error marking all notifications as read', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({
      success: false,
      message: 'Failed to mark all notifications as read'
    }, 500);
  }
};

// Delete notification
export const deleteNotification = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return c.json({
        success: false,
        message: 'Unauthorized'
      }, 401);
    }
    
    const { id } = c.req.valid('param');
    
    const success = await notificationService.deleteNotification(id, user.id);
    
    if (!success) {
      return c.json({
        success: false,
        message: 'Failed to delete notification'
      }, 404);
    }
    
    return c.json({
      success: true,
      message: 'Notification deleted'
    });
  } catch (error) {
    logger.error('Error deleting notification', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({
      success: false,
      message: 'Failed to delete notification'
    }, 500);
  }
};

// Delete all notifications for the authenticated user
export const deleteAllNotifications = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return c.json({
        success: false,
        message: 'Unauthorized'
      }, 401);
    }
    
    const count = await notificationService.deleteAllNotifications(user.id);
    
    return c.json({
      success: true,
      message: `Deleted ${count} notifications`,
      data: {
        count
      }
    });
  } catch (error) {
    logger.error('Error deleting all notifications', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({
      success: false,
      message: 'Failed to delete all notifications'
    }, 500);
  }
};

/**
 * Create a notification (for testing)
 */
export async function createNotification(c: Context) {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return c.json({
        success: false,
        message: 'Unauthorized'
      }, 401);
    }
    
    const { title, message, type, data, sendPush } = c.req.valid('json');
    
    try {
      const notification = await notificationService.createNotification(
        user.id,
        title,
        message,
        type,
        data || {},
        sendPush
      );
      
      return c.json({
        success: true,
        message: 'Notification created',
        data: {
          notification
        }
      });
    } catch (error) {
      logger.error('Error creating notification', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      
      return c.json({
        success: false,
        message: 'Failed to create notification'
      }, 500);
    }
  } catch (error) {
    logger.error('Error creating notification', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    
    return c.json({
      success: false,
      message: 'Failed to create notification'
    }, 500);
  }
}

// Get notification templates
export const getNotificationTemplates = async (c: Context) => {
  try {
    const tenantId = getTenantId(c);
    const page = parseInt(c.req.query('page') || '1');
    const limit = parseInt(c.req.query('limit') || '10');
    
    const { templates, total } = await notificationService.getNotificationTemplates(
      tenantId,
      page,
      limit
    );
    
    return c.json({
      templates,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    logger.error('Error getting notification templates', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({ error: 'Failed to get notification templates' }, 500);
  }
};

// Create notification template
export const createNotificationTemplate = async (c: Context) => {
  try {
    const tenantId = getTenantId(c);
    const data = await c.req.json();
    const validatedData = createTemplateSchema.parse(data);
    
    const template = await notificationService.createNotificationTemplate({
      ...validatedData,
      tenantId,
      variables: validatedData.variables || [],
      isSystem: validatedData.isSystem || false,
    });
    
    if (!template) {
      return c.json({ error: 'Failed to create template' }, 500);
    }
    
    return c.json({ template });
  } catch (error) {
    logger.error('Error creating notification template', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({ error: 'Failed to create template' }, 500);
  }
};

// Update notification preferences
export const updateNotificationPreferences = async (c: Context) => {
  try {
    const userId = getCurrentUserId(c);
    const tenantId = getTenantId(c);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const data = await c.req.json();
    const validatedData = updateNotificationPreferencesSchema.parse(data);
    
    const preference = await notificationService.updateNotificationPreferences(
      userId,
      validatedData.category,
      validatedData.channels,
      validatedData.enabled,
      tenantId
    );
    
    if (!preference) {
      return c.json({ error: 'Failed to update preferences' }, 500);
    }
    
    return c.json({ success: true, preference });
  } catch (error) {
    logger.error('Error updating notification preferences', {
      error: error instanceof Error ? error.message : 'Unknown error',
      tenantId: getTenantId(c)
    });
    
    return c.json({ error: 'Failed to update preferences' }, 500);
  }
};

// Get notification preferences
export const getNotificationPreferences = async (c: Context) => {
  try {
    const userId = getCurrentUserId(c);
    const tenantId = getTenantId(c);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const preferences = await notificationService.getUserNotificationPreferences(userId, tenantId);
    
    return c.json({ success: true, preferences });
  } catch (error) {
    logger.error('Error getting notification preferences', {
      error: error instanceof Error ? error.message : 'Unknown error',
      tenantId: getTenantId(c)
    });
    
    return c.json({ error: 'Failed to get preferences' }, 500);
  }
};

/**
 * Get notification analytics dashboard data
 */
export const getAnalyticsDashboard = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return c.json({ success: false, message: 'Unauthorized' }, 401);
    }

    // Get optional time range from query params
    const startDate = c.req.query('start');
    const endDate = c.req.query('end');
    
    let timeRange;
    if (startDate && endDate) {
      timeRange = {
        start: new Date(startDate),
        end: new Date(endDate)
      };
    }

    const dashboardData = await notificationAnalytics.getDashboardData(timeRange);

    return c.json({
      success: true,
      data: dashboardData
    });
  } catch (error) {
    logger.error('Error getting analytics dashboard', { error });
    return c.json({ 
      success: false, 
      message: 'Failed to get analytics dashboard' 
    }, 500);
  }
};

/**
 * Get real-time notification metrics
 */
export const getRealTimeMetrics = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return c.json({ success: false, message: 'Unauthorized' }, 401);
    }

    const metrics = await notificationAnalytics.getRealTimeMetrics();

    return c.json({
      success: true,
      data: metrics
    });
  } catch (error) {
    logger.error('Error getting real-time metrics', { error });
    return c.json({ 
      success: false, 
      message: 'Failed to get real-time metrics' 
    }, 500);
  }
};

/**
 * Generate analytics report
 */
export const generateAnalyticsReport = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return c.json({ success: false, message: 'Unauthorized' }, 401);
    }

    const startDate = c.req.query('start');
    const endDate = c.req.query('end');
    
    if (!startDate || !endDate) {
      return c.json({ 
        success: false, 
        message: 'Start and end dates are required' 
      }, 400);
    }

    const timeRange = {
      start: new Date(startDate),
      end: new Date(endDate)
    };

    // Optional filters
    const filters = {
      channels: c.req.query('channels')?.split(',') as any,
      userIds: c.req.query('userIds')?.split(','),
      tenantIds: c.req.query('tenantIds')?.split(','),
      notificationTypes: c.req.query('notificationTypes')?.split(',') as any
    };

    const report = await notificationAnalytics.generateAnalyticsReport(timeRange, filters);

    return c.json({
      success: true,
      data: report
    });
  } catch (error) {
    logger.error('Error generating analytics report', { error });
    return c.json({ 
      success: false, 
      message: 'Failed to generate analytics report' 
    }, 500);
  }
};

/**
 * Get notification insights
 */
export const getNotificationInsights = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return c.json({ success: false, message: 'Unauthorized' }, 401);
    }

    const startDate = c.req.query('start');
    const endDate = c.req.query('end');
    
    if (!startDate || !endDate) {
      return c.json({ 
        success: false, 
        message: 'Start and end dates are required' 
      }, 400);
    }

    const timeRange = {
      start: new Date(startDate),
      end: new Date(endDate)
    };

    const insights = await notificationAnalytics.generateInsights(timeRange);

    return c.json({
      success: true,
      data: { insights }
    });
  } catch (error) {
    logger.error('Error getting notification insights', { error });
    return c.json({ 
      success: false, 
      message: 'Failed to get notification insights' 
    }, 500);
  }
};

/**
 * Record notification event for analytics
 */
export const recordNotificationEvent = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return c.json({ success: false, message: 'Unauthorized' }, 401);
    }

    const body = await c.req.json();
    const { event, notificationId, channel, metadata } = body;

    if (!event || !notificationId || !channel) {
      return c.json({ 
        success: false, 
        message: 'Event, notificationId, and channel are required' 
      }, 400);
    }

    await notificationAnalytics.recordEvent(event, {
      userId: user.id,
      notificationId,
      channel,
      ...metadata
    });

    return c.json({
      success: true,
      message: 'Event recorded successfully'
    });
  } catch (error) {
    logger.error('Error recording notification event', { error });
    return c.json({ 
      success: false, 
      message: 'Failed to record notification event' 
    }, 500);
  }
};

// Export validators
export const validators = {
  getUserNotifications: zValidator('query', paginationSchema),
  notificationId: zValidator('param', notificationIdSchema),
  createNotification: zValidator('json', createNotificationSchema),
  createTemplate: zValidator('json', createTemplateSchema),
  analyticsTimeRange: zValidator('query', analyticsTimeRangeSchema),
  analyticsFilters: zValidator('query', analyticsFiltersSchema),
  recordEvent: zValidator('json', recordEventSchema),
};