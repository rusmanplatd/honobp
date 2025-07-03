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

// Validation schemas
export const createNotificationSchema = z.object({
  title: z.string().min(1).max(255),
  content: z.string().min(1),
  type: z.enum([
    NotificationType.INFO, 
    NotificationType.WARNING, 
    NotificationType.ERROR, 
    NotificationType.SUCCESS
  ]),
  channels: z.array(z.enum([
    NotificationChannel.EMAIL,
    NotificationChannel.SMS,
    NotificationChannel.PUSH,
    NotificationChannel.IN_APP
  ])).optional(),
  metadata: z.record(z.any()).optional(),
  expiresAt: z.string().datetime().optional(),
});

export const updateNotificationPreferencesSchema = z.object({
  category: z.string().min(1).max(100),
  channels: z.array(z.enum([
    NotificationChannel.EMAIL,
    NotificationChannel.SMS,
    NotificationChannel.PUSH,
    NotificationChannel.IN_APP
  ])),
  enabled: z.boolean(),
});

export const createTemplateSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  type: z.enum(['email', 'sms', 'in-app']),
  subject: z.string().max(255).optional(),
  content: z.string().min(1),
  variables: z.array(z.string()).optional(),
  isSystem: z.boolean().optional(),
});

export const updateTemplateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().optional(),
  type: z.enum(['email', 'sms', 'in-app']).optional(),
  subject: z.string().max(255).optional(),
  content: z.string().min(1).optional(),
  variables: z.array(z.string()).optional(),
  isSystem: z.boolean().optional(),
});

// WebSocket device registration schema
export const websocketDeviceSchema = z.object({
  deviceToken: z.string().min(10).max(255),
  deviceName: z.string().optional(),
  deviceType: z.string().optional(),
});

// Notification schemas
export const notificationSchema = NotificationSchema;

export const notificationListResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    notifications: z.array(notificationSchema),
    unreadCount: z.number(),
    pagination: PaginationSchema,
  }),
});

export const notificationCountResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    count: z.number(),
  }),
});

export const unreadCountResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    unreadCount: z.number(),
  }),
});

export const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z.record(z.any()).optional(),
});

export const notificationPreferenceSchema = NotificationPreferenceSchema;

export const notificationPreferenceResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    preferences: z.array(notificationPreferenceSchema),
  }),
});

export const updateNotificationPreferenceSchema = z.object({
  category: z.string(),
  channels: z.array(z.string()),
  enabled: z.boolean(),
});

export const createTenantNotificationSchema = z.object({
  title: z.string(),
  content: z.string(),
  type: z.enum([
    NotificationType.INFO,
    NotificationType.WARNING,
    NotificationType.ERROR,
    NotificationType.SUCCESS,
  ]),
  channels: z.array(z.enum([
    NotificationChannel.EMAIL,
    NotificationChannel.SMS,
    NotificationChannel.PUSH,
    NotificationChannel.IN_APP,
    NotificationChannel.WEBSOCKET,
  ])).optional(),
  metadata: z.record(z.any()).optional(),
});

// Schema for notification ID
export const notificationIdSchema = z.object({
  id: z.string().length(26),
});

// Schema for pagination
export const paginationSchema = PaginationSchema;

// Query parameter schema for getUserNotifications
export const getUserNotificationsQuerySchema = z.object({
  limit: z.string().regex(/^\d+$/).optional(),
  offset: z.string().regex(/^\d+$/).optional(),
  includeRead: z.string().regex(/^(true|false)$/).optional(),
});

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

// Send batch notification schema
const batchNotificationRequestSchema = z.object({
  userIds: z.array(z.string().length(26)).min(1).max(1000),
  title: z.string().min(1).max(255),
  content: z.string().min(1),
  type: z.enum([
    NotificationType.INFO,
    NotificationType.WARNING,
    NotificationType.ERROR,
    NotificationType.SUCCESS
  ]).default(NotificationType.INFO),
  channels: z.array(z.enum([
    NotificationChannel.EMAIL,
    NotificationChannel.SMS,
    NotificationChannel.PUSH,
    NotificationChannel.IN_APP,
    NotificationChannel.WEBSOCKET
  ])).default([NotificationChannel.IN_APP, NotificationChannel.WEBSOCKET]),
  metadata: z.record(z.any()).optional(),
  templateId: z.string().length(26).optional(),
  expiresAt: z.string().datetime().optional()
});

// Targeted notification schema
const targetedNotificationRequestSchema = z.object({
  title: z.string().min(1).max(255),
  content: z.string().min(1),
  type: z.enum([
    NotificationType.INFO,
    NotificationType.WARNING,
    NotificationType.ERROR,
    NotificationType.SUCCESS
  ]).default(NotificationType.INFO),
  channels: z.array(z.enum([
    NotificationChannel.EMAIL,
    NotificationChannel.SMS,
    NotificationChannel.PUSH,
    NotificationChannel.IN_APP,
    NotificationChannel.WEBSOCKET
  ])).default([NotificationChannel.IN_APP, NotificationChannel.WEBSOCKET]),
  metadata: z.record(z.any()).optional(),
  templateId: z.string().length(26).optional(),
  expiresAt: z.string().datetime().optional(),
  activityFilter: z.object({
    lastActiveAfter: z.string().datetime().optional(),
    lastActiveBefore: z.string().datetime().optional(),
    hasLoggedInSince: z.string().datetime().optional(),
    hasNotLoggedInSince: z.string().datetime().optional(),
    withPermission: z.string().optional(),
    withRole: z.string().length(26).optional()
  })
});

const targetedNotificationResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    success: z.number(),
    failed: z.number(),
    total: z.number()
  })
});

const batchNotificationResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    success: z.number(),
    failed: z.number()
  })
});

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

// Analytics schemas
export const analyticsTimeRangeSchema = z.object({
  start: z.string().datetime().optional(),
  end: z.string().datetime().optional()
});

export const analyticsFiltersSchema = z.object({
  channels: z.string().optional(),
  userIds: z.string().optional(),
  tenantIds: z.string().optional(),
  notificationTypes: z.string().optional()
});

export const recordEventSchema = z.object({
  event: z.enum(['sent', 'delivered', 'opened', 'clicked', 'failed', 'bounced', 'unsubscribed']),
  notificationId: z.string().length(26),
  channel: z.enum([
    NotificationChannel.EMAIL,
    NotificationChannel.SMS,
    NotificationChannel.PUSH,
    NotificationChannel.IN_APP,
    NotificationChannel.WEBSOCKET
  ]),
  metadata: z.record(z.any()).optional()
});

export const analyticsDashboardResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    realTime: z.any(),
    analytics: z.any(),
    insights: z.array(z.any()),
    lastUpdated: z.string().datetime()
  })
});

export const analyticsReportResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    timeRange: z.object({
      start: z.string().datetime(),
      end: z.string().datetime()
    }),
    overview: z.any(),
    channelPerformance: z.array(z.any()),
    userEngagement: z.any(),
    deliveryTrends: z.any(),
    contentPerformance: z.any(),
    insights: z.array(z.any()),
    recommendations: z.array(z.string()),
    generatedAt: z.string().datetime(),
    generationTime: z.number()
  })
});

export const realTimeMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    timestamp: z.string().datetime(),
    ratesPerMinute: z.object({
      sent: z.number(),
      delivered: z.number(),
      opened: z.number(),
      failed: z.number()
    }),
    activeChannels: z.array(z.any()),
    topContent: z.array(z.any()),
    systemHealth: z.any(),
    alerts: z.array(z.any())
  })
});

export const insightsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    insights: z.array(z.object({
      type: z.string(),
      severity: z.enum(['low', 'medium', 'high']),
      title: z.string(),
      description: z.string(),
      impact: z.number(),
      confidence: z.number(),
      actionable: z.boolean(),
      recommendations: z.array(z.string()).optional(),
      metadata: z.record(z.any())
    }))
  })
});

// Export validators
export const validators = {
  getUserNotifications: zValidator('query', paginationSchema),
  notificationId: zValidator('param', notificationIdSchema),
  createNotification: zValidator('json', createNotificationSchema),
  analyticsTimeRange: zValidator('query', analyticsTimeRangeSchema),
  analyticsFilters: zValidator('query', analyticsFiltersSchema),
  recordEvent: zValidator('json', recordEventSchema),
};