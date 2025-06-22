import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
import * as notificationController from '../controllers/notification.controller';
import { permissionMiddleware } from '../middlewares/permission';
import { z } from 'zod';

// Define schemas for OpenAPI documentation
const notificationSchema = z.object({
  id: z.number(),
  userId: z.number(),
  title: z.string(),
  message: z.string(),
  type: z.string(),
  read: z.boolean(),
  data: z.record(z.any()).optional(),
  createdAt: z.string().datetime(),
  readAt: z.string().datetime().nullable(),
});

const notificationResponseSchema = z.object({
  success: z.boolean(),
  data: notificationSchema,
});

const notificationsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(notificationSchema),
  pagination: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
  }),
});

const countResponseSchema = z.object({
  success: z.boolean(),
  count: z.number(),
});

const notificationPreferencesSchema = z.object({
  email: z.boolean(),
  push: z.boolean(),
  sms: z.boolean(),
  inApp: z.boolean(),
});

const notificationPreferencesResponseSchema = z.object({
  success: z.boolean(),
  preferences: notificationPreferencesSchema,
});

const sendNotificationSchema = z.object({
  userId: z.number().optional(),
  userIds: z.array(z.number()).optional(),
  title: z.string(),
  message: z.string(),
  type: z.string(),
  data: z.record(z.any()).optional(),
  channels: z.array(z.enum(['email', 'push', 'sms', 'inApp'])).optional(),
});

const batchNotificationSchema = z.object({
  roleId: z.number().optional(),
  tenantId: z.number().optional(),
  filter: z.record(z.any()).optional(),
  title: z.string(),
  message: z.string(),
  type: z.string(),
  data: z.record(z.any()).optional(),
  channels: z.array(z.enum(['email', 'push', 'sms', 'inApp'])).optional(),
});

const targetedNotificationSchema = z.object({
  activityType: z.string(),
  timeframe: z.object({
    unit: z.enum(['minutes', 'hours', 'days']),
    value: z.number(),
  }),
  title: z.string(),
  message: z.string(),
  type: z.string(),
  data: z.record(z.any()).optional(),
  channels: z.array(z.enum(['email', 'push', 'sms', 'inApp'])).optional(),
});

const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Create router
const notificationRouter = new OpenAPIHono();

// Apply auth middleware to all routes
notificationRouter.use('*', authMiddleware);

// Apply tenant middleware to all routes
notificationRouter.use('*', tenantMiddleware);

// Get user's notifications
notificationRouter.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Notifications'],
    summary: 'Get user notifications',
    description: 'Returns a list of notifications for the current user',
    security: [{ bearerAuth: [] }],
    request: {
      query: z.object({
        page: z.string().optional(),
        limit: z.string().optional(),
        read: z.enum(['true', 'false']).optional(),
      }),
    },
    responses: {
      200: {
        description: 'List of notifications',
        content: {
          'application/json': {
            schema: notificationsResponseSchema,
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
  notificationController.getUserNotifications
);

// Get unread notification count
notificationRouter.openapi(
  createRoute({
    method: 'get',
    path: '/count',
    tags: ['Notifications'],
    summary: 'Get unread notification count',
    description: 'Returns the count of unread notifications for the current user',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Unread notification count',
        content: {
          'application/json': {
            schema: countResponseSchema,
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
  notificationController.getUnreadCount
);

// Mark notification as read
notificationRouter.openapi(
  createRoute({
    method: 'put',
    path: '/:id/read',
    tags: ['Notifications'],
    summary: 'Mark notification as read',
    description: 'Marks a specific notification as read',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'Notification marked as read',
        content: {
          'application/json': {
            schema: successResponseSchema,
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
  notificationController.markAsRead
);

// Mark all notifications as read
notificationRouter.openapi(
  createRoute({
    method: 'put',
    path: '/read-all',
    tags: ['Notifications'],
    summary: 'Mark all notifications as read',
    description: 'Marks all notifications for the current user as read',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'All notifications marked as read',
        content: {
          'application/json': {
            schema: successResponseSchema,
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
  notificationController.markAllAsRead
);

// Delete notification
notificationRouter.openapi(
  createRoute({
    method: 'delete',
    path: '/:id',
    tags: ['Notifications'],
    summary: 'Delete notification',
    description: 'Deletes a specific notification',
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        id: z.string(),
      }),
    },
    responses: {
      200: {
        description: 'Notification deleted',
        content: {
          'application/json': {
            schema: successResponseSchema,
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
  notificationController.deleteNotification
);

// Get notification preferences
notificationRouter.openapi(
  createRoute({
    method: 'get',
    path: '/preferences',
    tags: ['Notifications'],
    summary: 'Get notification preferences',
    description: 'Returns the notification preferences for the current user',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Notification preferences',
        content: {
          'application/json': {
            schema: notificationPreferencesResponseSchema,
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
  notificationController.getNotificationPreferences
);

// Update notification preferences
notificationRouter.openapi(
  createRoute({
    method: 'put',
    path: '/preferences',
    tags: ['Notifications'],
    summary: 'Update notification preferences',
    description: 'Updates the notification preferences for the current user',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: notificationPreferencesSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Notification preferences updated',
        content: {
          'application/json': {
            schema: notificationPreferencesResponseSchema,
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
  notificationController.updateNotificationPreferences
);

// Get notification templates (admin only)
notificationRouter.openapi(
  createRoute({
    method: 'get',
    path: '/templates',
    tags: ['Notifications'],
    summary: 'Get notification templates',
    description: 'Returns all notification templates (admin only)',
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: 'Notification templates',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              templates: z.array(z.object({
                id: z.number(),
                name: z.string(),
                type: z.string(),
                template: z.string(),
              })),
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
        description: 'Forbidden',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  notificationController.getNotificationTemplates
);

// Create notification (admin only)
notificationRouter.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Notifications'],
    summary: 'Send notification',
    description: 'Sends a notification to one or more users (admin only)',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: sendNotificationSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: 'Notification sent',
        content: {
          'application/json': {
            schema: successResponseSchema,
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
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: 'Forbidden',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  notificationController.sendNotification
);

// Send batch notification (admin only)
notificationRouter.openapi(
  createRoute({
    method: 'post',
    path: '/batch',
    tags: ['Notifications'],
    summary: 'Send batch notification',
    description: 'Sends a notification to a batch of users based on role, tenant, or filter (admin only)',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: batchNotificationSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: 'Batch notification sent',
        content: {
          'application/json': {
            schema: successResponseSchema,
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
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: 'Forbidden',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  permissionMiddleware('notifications.send_batch'),
  async (c) => {
    // Forward to the OpenAPI controller
    return notificationController.default.fetch(c.req.raw, c.env);
  }
);

// Send targeted notification based on user activity (admin only)
notificationRouter.openapi(
  createRoute({
    method: 'post',
    path: '/targeted',
    tags: ['Notifications'],
    summary: 'Send targeted notification',
    description: 'Sends a notification to users based on their activity (admin only)',
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          'application/json': {
            schema: targetedNotificationSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: 'Targeted notification sent',
        content: {
          'application/json': {
            schema: successResponseSchema,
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
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      403: {
        description: 'Forbidden',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  permissionMiddleware('notifications.send_targeted'),
  async (c) => {
    // Forward to the OpenAPI controller
    return notificationController.default.fetch(c.req.raw, c.env);
  }
);

export default notificationRouter; 