import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import * as notificationController from '../controllers/notification.controller';
import { authenticate } from '../middlewares/auth';
import { z } from 'zod';
import {
  // Import schemas from controller
  notificationSchema,
  notificationListResponseSchema,
  unreadCountResponseSchema,
  successResponseSchema,
  createNotificationSchema
} from '../controllers/notification.controller';

// Create router
const router = new OpenAPIHono();

// Apply authentication middleware to all routes
router.use('*', authenticate);

// Schema definitions
// All schemas moved to controller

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