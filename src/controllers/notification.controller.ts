import type { Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { NotificationService, NotificationType, NotificationChannel, NotificationStatus } from '../services/notification.service';
import { logger } from '../utils/observability';
import { getTenantId } from '../utils/tenantUtils';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { errorResponseSchema } from '../utils/validator';


const notificationService = new NotificationService();



// Validation schemas
const createNotificationSchema = z.object({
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

const updateNotificationPreferencesSchema = z.object({
  category: z.string().min(1).max(100),
  channels: z.array(z.enum([
    NotificationChannel.EMAIL,
    NotificationChannel.SMS,
    NotificationChannel.PUSH,
    NotificationChannel.IN_APP
  ])),
  enabled: z.boolean(),
});

const createTemplateSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  type: z.enum(['email', 'sms', 'in-app']),
  subject: z.string().max(255).optional(),
  content: z.string().min(1),
  variables: z.array(z.string()).optional(),
  isSystem: z.boolean().optional(),
});

const updateTemplateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().optional(),
  type: z.enum(['email', 'sms', 'in-app']).optional(),
  subject: z.string().max(255).optional(),
  content: z.string().min(1).optional(),
  variables: z.array(z.string()).optional(),
  isSystem: z.boolean().optional(),
});

// WebSocket device registration schema
const websocketDeviceSchema = z.object({
  deviceToken: z.string().min(10).max(255),
  deviceName: z.string().optional(),
  deviceType: z.string().optional(),
});

// Notification schemas
const notificationSchema = z.object({
  id: z.number(),
  title: z.string(),
  content: z.string(),
  type: z.string(),
  status: z.string(),
  createdAt: z.string().datetime(),
  readAt: z.string().datetime().nullable().optional(),
});

const notificationListResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    notifications: z.array(notificationSchema),
    total: z.number(),
    page: z.number(),
    limit: z.number(),
  }),
});

const notificationCountResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    count: z.number(),
  }),
});

const notificationPreferenceSchema = z.object({
  category: z.string(),
  channels: z.array(z.string()),
  enabled: z.boolean(),
});

const notificationPreferenceResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    preferences: z.array(notificationPreferenceSchema),
  }),
});

const updateNotificationPreferenceSchema = z.object({
  category: z.string(),
  channels: z.array(z.string()),
  enabled: z.boolean(),
});

const createTenantNotificationSchema = z.object({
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

// Get current user ID from the context
function getCurrentUserId(c: Context): number | null {
  const user = c.get('user');
  return user?.id || null;
}

// Get user's notifications
export const getUserNotifications = async (c: Context) => {
  try {
    const userId = getCurrentUserId(c);
    const tenantId = getTenantId(c);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    // Get query parameters
    const { status, page = '1', limit = '10' } = c.req.query();
    
    // Parse page and limit
    const pageNumber = parseInt(page, 10) || 1;
    const limitNumber = parseInt(limit, 10) || 10;
    
    // Get notifications
    const { notifications, total } = await notificationService.getUserNotifications(
      userId,
      pageNumber,
      limitNumber,
      status as NotificationStatus | undefined,
      tenantId
    );
    
    // Map notifications to response format
    const mappedNotifications = notifications.map(notification => ({
      id: notification.id,
      title: notification.title,
      content: notification.content,
      type: notification.type,
      status: notification.status,
      createdAt: notification.createdAt?.toISOString() || new Date().toISOString(),
      readAt: notification.readAt?.toISOString() || null
    }));
    
    return c.json({
      success: true,
      data: {
        notifications: mappedNotifications,
        total,
        page: pageNumber,
        limit: limitNumber
      }
    });
  } catch (error) {
    logger.error('Failed to get user notifications', {
      error: error instanceof Error ? error.message : 'Unknown error',
      tenantId: getTenantId(c)
    });
    
    return c.json({ error: 'Failed to get notifications' }, 500);
  }
};

// Get unread notification count
export const getUnreadCount = async (c: Context) => {
  try {
    const userId = getCurrentUserId(c);
    const tenantId = getTenantId(c);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const count = await notificationService.getUnreadNotificationCount(userId, tenantId);
    
    return c.json({ count });
  } catch (error) {
    logger.error('Error getting unread notification count', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({ error: 'Failed to get unread count' }, 500);
  }
};

// Mark notification as read
export const markAsRead = async (c: Context) => {
  try {
    const userId = getCurrentUserId(c);
    const tenantId = getTenantId(c);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const notificationId = parseInt(c.req.param('id'));
    
    if (isNaN(notificationId)) {
      return c.json({ error: 'Invalid notification ID' }, 400);
    }
    
    const success = await notificationService.markNotificationAsRead(notificationId, userId, tenantId);
    
    if (!success) {
      return c.json({ error: 'Failed to mark notification as read' }, 500);
    }
    
    return c.json({ success: true });
  } catch (error) {
    logger.error('Error marking notification as read', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({ error: 'Failed to mark notification as read' }, 500);
  }
};

// Mark all notifications as read
export const markAllAsRead = async (c: Context) => {
  try {
    const userId = getCurrentUserId(c);
    const tenantId = getTenantId(c);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const success = await notificationService.markAllNotificationsAsRead(userId, tenantId);
    
    if (!success) {
      return c.json({ error: 'Failed to mark all notifications as read' }, 500);
    }
    
    return c.json({ success: true });
  } catch (error) {
    logger.error('Error marking all notifications as read', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({ error: 'Failed to mark all notifications as read' }, 500);
  }
};

// Delete notification
export const deleteNotification = async (c: Context) => {
  try {
    const userId = getCurrentUserId(c);
    const tenantId = getTenantId(c);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const notificationId = parseInt(c.req.param('id'));
    
    if (isNaN(notificationId)) {
      return c.json({ error: 'Invalid notification ID' }, 400);
    }
    
    const success = await notificationService.deleteNotification(notificationId, userId, tenantId);
    
    if (!success) {
      return c.json({ error: 'Failed to delete notification' }, 500);
    }
    
    return c.json({ success: true });
  } catch (error) {
    logger.error('Error deleting notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({ error: 'Failed to delete notification' }, 500);
  }
};

// Send notification
export const sendNotification = async (c: Context) => {
  try {
    const userId = getCurrentUserId(c);
    const tenantId = getTenantId(c);
    
    if (!userId) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    
    const data = await c.req.json();
    const validatedData = createNotificationSchema.parse(data);
    
    const success = await notificationService.sendNotification({
      userId,
      tenantId,
      title: validatedData.title,
      content: validatedData.content,
      type: validatedData.type,
      channels: validatedData.channels,
      metadata: validatedData.metadata,
      expiresAt: validatedData.expiresAt ? new Date(validatedData.expiresAt) : undefined,
    });
    
    if (!success) {
      return c.json({ error: 'Failed to send notification' }, 500);
    }
    
    return c.json({ success: true });
  } catch (error) {
    logger.error('Error sending notification', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return c.json({ error: 'Failed to send notification' }, 500);
  }
};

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
  userIds: z.array(z.number()).min(1).max(1000),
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
  templateId: z.number().optional(),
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
  templateId: z.number().optional(),
  expiresAt: z.string().datetime().optional(),
  activityFilter: z.object({
    lastActiveAfter: z.string().datetime().optional(),
    lastActiveBefore: z.string().datetime().optional(),
    hasLoggedInSince: z.string().datetime().optional(),
    hasNotLoggedInSince: z.string().datetime().optional(),
    withPermission: z.string().optional(),
    withRole: z.number().optional()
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

// Routes
export const notificationRoutes = new OpenAPIHono()
  // Get user notifications
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Notifications'],
      summary: 'Get user notifications',
      description: 'Get notifications for the authenticated user',
      security: [{ bearerAuth: [] }],
      request: {
        query: z.object({
          page: z.string().optional(),
          limit: z.string().optional(),
          status: z.enum([NotificationStatus.READ, NotificationStatus.UNREAD]).optional(),
        }),
      },
      responses: {
        200: {
          description: 'Notifications retrieved successfully',
          content: {
            'application/json': {
              schema: notificationListResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const userId = c.get('userId');
        const query = c.req.query();
        const page = query.page ? parseInt(query.page) : 1;
        const limit = query.limit ? parseInt(query.limit) : 10;
        const status = query.status as NotificationStatus | undefined;

        const { notifications, total } = await notificationService.getUserNotifications(
          userId,
          page,
          limit,
          status
        );

        return c.json({
          success: true,
          data: {
            notifications,
            total,
            page,
            limit,
          },
        });
      } catch (error) {
        logger.error('Error retrieving notifications', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });

        return c.json({
          success: false,
          message: 'Failed to retrieve notifications',
        }, 500);
      }
    }
  )

  // Get unread notification count
  .openapi(
    createRoute({
      method: 'get',
      path: '/count',
      tags: ['Notifications'],
      summary: 'Get unread notification count',
      description: 'Get count of unread notifications for the authenticated user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Notification count retrieved successfully',
          content: {
            'application/json': {
              schema: notificationCountResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const userId = c.get('userId');
        const count = await notificationService.getUnreadNotificationCount(userId);

        return c.json({
          success: true,
          data: {
            count,
          },
        });
      } catch (error) {
        logger.error('Error retrieving notification count', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });

        return c.json({
          success: false,
          message: 'Failed to retrieve notification count',
        }, 500);
      }
    }
  )

  // Mark notification as read
  .openapi(
    createRoute({
      method: 'put',
      path: '/:id/read',
      tags: ['Notifications'],
      summary: 'Mark notification as read',
      description: 'Mark a specific notification as read',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string(),
        }),
      },
      responses: {
        200: {
          description: 'Notification marked as read successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        404: {
          description: 'Notification not found',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const userId = c.get('userId');
        const id = parseInt(c.req.param('id'));

        if (isNaN(id)) {
          return c.json({
            success: false,
            message: 'Invalid notification ID',
          }, 400);
        }

        const success = await notificationService.markNotificationAsRead(id, userId);

        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to mark notification as read',
          }, 404);
        }

        return c.json({
          success: true,
          message: 'Notification marked as read',
        });
      } catch (error) {
        logger.error('Error marking notification as read', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });

        return c.json({
          success: false,
          message: 'Failed to mark notification as read',
        }, 500);
      }
    }
  )

  // Mark all notifications as read
  .openapi(
    createRoute({
      method: 'put',
      path: '/read-all',
      tags: ['Notifications'],
      summary: 'Mark all notifications as read',
      description: 'Mark all notifications as read for the authenticated user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'All notifications marked as read successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const userId = c.get('userId');
        const success = await notificationService.markAllNotificationsAsRead(userId);

        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to mark all notifications as read',
          }, 500);
        }

        return c.json({
          success: true,
          message: 'All notifications marked as read',
        });
      } catch (error) {
        logger.error('Error marking all notifications as read', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });

        return c.json({
          success: false,
          message: 'Failed to mark all notifications as read',
        }, 500);
      }
    }
  )

  // Delete notification
  .openapi(
    createRoute({
      method: 'delete',
      path: '/:id',
      tags: ['Notifications'],
      summary: 'Delete notification',
      description: 'Delete a specific notification',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string(),
        }),
      },
      responses: {
        200: {
          description: 'Notification deleted successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        404: {
          description: 'Notification not found',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const userId = c.get('userId');
        const id = parseInt(c.req.param('id'));

        if (isNaN(id)) {
          return c.json({
            success: false,
            message: 'Invalid notification ID',
          }, 400);
        }

        const success = await notificationService.deleteNotification(id, userId);

        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to delete notification',
          }, 404);
        }

        return c.json({
          success: true,
          message: 'Notification deleted',
        });
      } catch (error) {
        logger.error('Error deleting notification', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });

        return c.json({
          success: false,
          message: 'Failed to delete notification',
        }, 500);
      }
    }
  )

  // Get notification preferences
  .openapi(
    createRoute({
      method: 'get',
      path: '/preferences',
      tags: ['Notifications'],
      summary: 'Get notification preferences',
      description: 'Get notification preferences for the authenticated user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Notification preferences retrieved successfully',
          content: {
            'application/json': {
              schema: notificationPreferenceResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const userId = c.get('userId');
        const preferences = await notificationService.getUserNotificationPreferences(userId);

        return c.json({
          success: true,
          data: {
            preferences: preferences.map(pref => ({
              category: pref.category,
              channels: pref.channels as string[],
              enabled: pref.enabled || false,
            })),
          },
        });
      } catch (error) {
        logger.error('Error retrieving notification preferences', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });

        return c.json({
          success: false,
          message: 'Failed to retrieve notification preferences',
        }, 500);
      }
    }
  )

  // Update notification preferences
  .openapi(
    createRoute({
      method: 'put',
      path: '/preferences',
      tags: ['Notifications'],
      summary: 'Update notification preferences',
      description: 'Update notification preferences for the authenticated user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: updateNotificationPreferenceSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Notification preferences updated successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
                data: z.object({
                  preference: notificationPreferenceSchema,
                }).optional(),
              }),
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const userId = c.get('userId');
        const { category, channels, enabled } = await c.req.json();

        const preference = await notificationService.updateNotificationPreferences(
          userId,
          category,
          channels,
          enabled
        );

        if (!preference) {
          return c.json({
            success: false,
            message: 'Failed to update notification preferences',
          }, 500);
        }

        return c.json({
          success: true,
          message: 'Notification preferences updated',
          data: {
            preference: {
              category: preference.category,
              channels: preference.channels as string[],
              enabled: preference.enabled || false,
            },
          },
        });
      } catch (error) {
        logger.error('Error updating notification preferences', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });

        return c.json({
          success: false,
          message: 'Failed to update notification preferences',
        }, 500);
      }
    }
  )

  // Register WebSocket device
  .openapi(
    createRoute({
      method: 'post',
      path: '/devices/websocket',
      tags: ['Notifications'],
      summary: 'Register WebSocket device',
      description: 'Register a WebSocket device for the authenticated user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: websocketDeviceSchema,
            },
          },
        },
      },
      responses: {
        201: {
          description: 'WebSocket device registered successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
                data: z.object({
                  deviceId: z.number(),
                }),
              }),
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const userId = c.get('userId');
        const tenantId = c.get('tenantId');
        const { deviceToken, deviceName, deviceType } = await c.req.json();

        // Check if device already exists
        const existingDevice = await notificationService.getWebSocketDeviceByToken(deviceToken);
        
        if (existingDevice) {
          // Update last active time
          await notificationService.updateWebSocketDevice(existingDevice.id, {
            lastActiveAt: new Date(),
          });
          
          return c.json({
            success: true,
            message: 'WebSocket device already registered',
            data: {
              deviceId: existingDevice.id,
            },
          });
        }

        // Register new device
        const device = await notificationService.registerWebSocketDevice({
          userId,
          tenantId,
          deviceToken,
          deviceName,
          deviceType,
          lastActiveAt: new Date(),
        });

        if (!device) {
          return c.json({
            success: false,
            message: 'Failed to register WebSocket device',
          }, 500);
        }

        return c.json({
          success: true,
          message: 'WebSocket device registered',
          data: {
            deviceId: device.id,
          },
        }, 201);
      } catch (error) {
        logger.error('Error registering WebSocket device', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });

        return c.json({
          success: false,
          message: 'Failed to register WebSocket device',
        }, 500);
      }
    }
  )

  // Unregister WebSocket device
  .openapi(
    createRoute({
      method: 'delete',
      path: '/devices/websocket/:token',
      tags: ['Notifications'],
      summary: 'Unregister WebSocket device',
      description: 'Unregister a WebSocket device for the authenticated user',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          token: z.string(),
        }),
      },
      responses: {
        200: {
          description: 'WebSocket device unregistered successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        404: {
          description: 'Device not found',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const userId = c.get('userId');
        const token = c.req.param('token');

        const success = await notificationService.unregisterWebSocketDevice(token, userId);

        if (!success) {
          return c.json({
            success: false,
            message: 'Device not found or not owned by user',
          }, 404);
        }

        return c.json({
          success: true,
          message: 'WebSocket device unregistered',
        });
      } catch (error) {
        logger.error('Error unregistering WebSocket device', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });

        return c.json({
          success: false,
          message: 'Failed to unregister WebSocket device',
        }, 500);
      }
    }
  )

  // Admin: Create notification for specific user
  .openapi(
    createRoute({
      method: 'post',
      path: '/admin/send',
      tags: ['Notifications'],
      summary: 'Create notification for specific user',
      description: 'Create and send a notification to a specific user (admin only)',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: createNotificationSchema,
            },
          },
        },
      },
      responses: {
        201: {
          description: 'Notification created and sent successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
                data: z.object({
                  notificationId: z.number(),
                }),
              }),
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        403: {
          description: 'Forbidden - Requires admin permission',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        // Check admin permission
        const hasPermission = c.get('permissions').includes('notifications:admin');
        
        if (!hasPermission) {
          return c.json({
            success: false,
            message: 'Insufficient permissions to create notifications',
          }, 403);
        }

        const { userId, title, content, type, channels, metadata, expiresAt } = await c.req.json();
        const tenantId = c.get('tenantId');

        // Create and send notification
        const notification = await notificationService.createNotification({
          userId,
          tenantId,
          title,
          content,
          type,
          channels,
          metadata,
          expiresAt: expiresAt ? new Date(expiresAt) : undefined,
        });

        if (!notification) {
          return c.json({
            success: false,
            message: 'Failed to create notification',
          }, 500);
        }

        // Send notification through specified channels
        const sent = await notificationService.sendNotification({
          userId,
          tenantId,
          title,
          content,
          type,
          channels,
          metadata,
          expiresAt: expiresAt ? new Date(expiresAt) : undefined,
        });

        return c.json({
          success: true,
          message: sent ? 'Notification created and sent' : 'Notification created but sending failed',
          data: {
            notificationId: notification.id,
          },
        }, 201);
      } catch (error) {
        logger.error('Error creating notification', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });

        return c.json({
          success: false,
          message: 'Failed to create notification',
        }, 500);
      }
    }
  )

  // Admin: Send notification to all users in tenant
  .openapi(
    createRoute({
      method: 'post',
      path: '/admin/send-tenant',
      tags: ['Notifications'],
      summary: 'Send notification to all users in tenant',
      description: 'Create and send a notification to all users in the current tenant (admin only)',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: createTenantNotificationSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Tenant notification sent successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
        403: {
          description: 'Forbidden - Requires admin permission',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        // Check admin permission
        const hasPermission = c.get('permissions').includes('notifications:admin');
        
        if (!hasPermission) {
          return c.json({
            success: false,
            message: 'Insufficient permissions to send tenant notifications',
          }, 403);
        }

        const { title, content, type, channels, metadata } = await c.req.json();
        const tenantId = c.get('tenantId');

        // Send notification to all users in tenant
        const success = await notificationService.sendTenantNotification(
          tenantId,
          title,
          content,
          type,
          channels
        );

        if (!success) {
          return c.json({
            success: false,
            message: 'Failed to send tenant notification',
          }, 500);
        }

        return c.json({
          success: true,
          message: 'Tenant notification sent',
        });
      } catch (error) {
        logger.error('Error sending tenant notification', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });

        return c.json({
          success: false,
          message: 'Failed to send tenant notification',
        }, 500);
      }
    }
  )

  // Send batch notifications
  .openapi(createRoute({
    method: 'post',
    path: '/batch',
    tags: ['Notifications'],
    summary: 'Send batch notifications to multiple users',
    description: 'Send the same notification to multiple users at once',
    request: {
      body: {
        content: {
          'application/json': {
            schema: batchNotificationRequestSchema,
          },
        },
        required: true,
      },
    },
    responses: {
      200: {
        description: 'Batch notification sent successfully',
        content: {
          'application/json': {
            schema: batchNotificationResponseSchema,
          },
        },
      },
      400: {
        description: 'Bad request',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Internal server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }), async (c) => {
    try {
      const body = c.req.valid('json');
      const tenantId = getTenantId(c);

      const result = await notificationService.sendBatchNotification({
        userIds: body.userIds,
        tenantId,
        title: body.title,
        content: body.content,
        type: body.type,
        channels: body.channels,
        metadata: body.metadata,
        templateId: body.templateId,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined
      });

      return c.json({
        success: true,
        data: result
      });
    } catch (error) {
      logger.error('Error sending batch notification', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      
      return c.json({
        success: false,
        error: 'Failed to send batch notification'
      }, 500);
    }
  })

  // Send targeted notifications based on user activity
  .openapi(createRoute({
    method: 'post',
    path: '/targeted',
    tags: ['Notifications'],
    summary: 'Send targeted notifications based on user activity',
    description: 'Send notifications to users filtered by their activity patterns',
    request: {
      body: {
        content: {
          'application/json': {
            schema: targetedNotificationRequestSchema,
          },
        },
        required: true,
      },
    },
    responses: {
      200: {
        description: 'Targeted notifications sent successfully',
        content: {
          'application/json': {
            schema: targetedNotificationResponseSchema,
          },
        },
      },
      400: {
        description: 'Bad request',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Internal server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }), async (c) => {
    try {
      const body = c.req.valid('json');
      const tenantId = getTenantId(c);

      // Convert date strings to Date objects
      const activityFilter = {
        ...body.activityFilter,
        tenantId,
        lastActiveAfter: body.activityFilter.lastActiveAfter ? new Date(body.activityFilter.lastActiveAfter) : undefined,
        lastActiveBefore: body.activityFilter.lastActiveBefore ? new Date(body.activityFilter.lastActiveBefore) : undefined,
        hasLoggedInSince: body.activityFilter.hasLoggedInSince ? new Date(body.activityFilter.hasLoggedInSince) : undefined,
        hasNotLoggedInSince: body.activityFilter.hasNotLoggedInSince ? new Date(body.activityFilter.hasNotLoggedInSince) : undefined
      };

      const result = await notificationService.sendTargetedNotificationsByActivity(
        {
          title: body.title,
          content: body.content,
          type: body.type,
          channels: body.channels,
          metadata: body.metadata,
          templateId: body.templateId,
          tenantId,
          expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined
        },
        activityFilter
      );

      return c.json({
        success: true,
        data: result
      });
    } catch (error) {
      logger.error('Error sending targeted notifications', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      
      return c.json({
        success: false,
        error: 'Failed to send targeted notifications'
      }, 500);
    }
  });

export default notificationRoutes; 