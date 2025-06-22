import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import * as notificationController from '../controllers/notification.controller';
import { authenticate } from '../middlewares/auth';
import { z } from 'zod';

// Create router
const router = new OpenAPIHono();

// Apply authentication middleware to all routes
router.use('*', authenticate);

// Schema definitions
const notificationSchema = z.object({
  id: z.number(),
  userId: z.number(),
  title: z.string(),
  message: z.string().optional(),
  content: z.string().optional(),
  type: z.string(),
  status: z.string().optional(),
  isRead: z.boolean().optional(),
  data: z.record(z.any()).optional(),
  createdAt: z.string().optional(),
  readAt: z.string().nullable().optional(),
});

const notificationListResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    notifications: z.array(notificationSchema),
    unreadCount: z.number(),
    pagination: z.object({
      limit: z.number(),
      offset: z.number(),
      includeRead: z.boolean(),
    }),
  }),
});

const unreadCountResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    unreadCount: z.number(),
  }),
});

const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  data: z.record(z.any()).optional(),
});

const createNotificationSchema = z.object({
  title: z.string().min(1).max(255),
  message: z.string().min(1),
  type: z.enum(['info', 'warning', 'error', 'success']).default('info'),
  data: z.record(z.any()).optional(),
  sendPush: z.boolean().default(true),
});

// Get notifications for the authenticated user
router.openapi(
  createRoute({
    method: 'get',
    path: '/',
    tags: ['Notifications'],
    summary: 'Get user notifications',
    description: 'Retrieves notifications for the authenticated user',
    request: {
      query: z.object({
        limit: z.string().regex(/^\d+$/).optional(),
        offset: z.string().regex(/^\d+$/).optional(),
        includeRead: z.string().regex(/^(true|false)$/).optional(),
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
            schema: successResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: successResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  notificationController.validators.getUserNotifications,
  notificationController.getUserNotifications
);

// Get unread notification count
router.openapi(
  createRoute({
    method: 'get',
    path: '/unread-count',
    tags: ['Notifications'],
    summary: 'Get unread notification count',
    description: 'Returns the number of unread notifications for the authenticated user',
    responses: {
      200: {
        description: 'Unread count retrieved successfully',
        content: {
          'application/json': {
            schema: unreadCountResponseSchema,
          },
        },
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: successResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: successResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  notificationController.getUnreadCount
);

// Mark a notification as read
router.openapi(
  createRoute({
    method: 'patch',
    path: '/:id/read',
    tags: ['Notifications'],
    summary: 'Mark notification as read',
    description: 'Marks a specific notification as read',
    request: {
      params: z.object({
        id: z.string().regex(/^\d+$/),
      }),
    },
    responses: {
      200: {
        description: 'Notification marked as read successfully',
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
            schema: successResponseSchema,
          },
        },
      },
      404: {
        description: 'Notification not found',
        content: {
          'application/json': {
            schema: successResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: successResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  notificationController.validators.notificationId,
  notificationController.markAsRead
);

// Mark all notifications as read
router.openapi(
  createRoute({
    method: 'patch',
    path: '/read-all',
    tags: ['Notifications'],
    summary: 'Mark all notifications as read',
    description: 'Marks all notifications as read for the authenticated user',
    responses: {
      200: {
        description: 'All notifications marked as read successfully',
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
            schema: successResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: successResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  notificationController.markAllAsRead
);

// Delete a notification
router.openapi(
  createRoute({
    method: 'delete',
    path: '/:id',
    tags: ['Notifications'],
    summary: 'Delete notification',
    description: 'Deletes a specific notification',
    request: {
      params: z.object({
        id: z.string().regex(/^\d+$/),
      }),
    },
    responses: {
      200: {
        description: 'Notification deleted successfully',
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
            schema: successResponseSchema,
          },
        },
      },
      404: {
        description: 'Notification not found',
        content: {
          'application/json': {
            schema: successResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: successResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  notificationController.validators.notificationId,
  notificationController.deleteNotification
);

// Delete all notifications
router.openapi(
  createRoute({
    method: 'delete',
    path: '/',
    tags: ['Notifications'],
    summary: 'Delete all notifications',
    description: 'Deletes all notifications for the authenticated user',
    responses: {
      200: {
        description: 'All notifications deleted successfully',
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
            schema: successResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: successResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  notificationController.deleteAllNotifications
);

// Create a notification (for testing)
router.openapi(
  createRoute({
    method: 'post',
    path: '/',
    tags: ['Notifications'],
    summary: 'Create notification',
    description: 'Creates a new notification for testing purposes',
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
      200: {
        description: 'Notification created successfully',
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
            schema: successResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: successResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  notificationController.validators.createNotification,
  notificationController.createNotification
);

export default router; 