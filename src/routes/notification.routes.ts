import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import * as notificationController from '../controllers/notification.controller';
import { authenticate, hasPermission, hasAnyPermission } from '../middlewares/auth';
import { permissionMiddleware, anyPermissionMiddleware } from '../middlewares/permission';
import { z } from 'zod';
import {
  // Import schemas from controller
  notificationSchema,
  notificationListResponseSchema,
  unreadCountResponseSchema,
  successResponseSchema,
  createNotificationSchema,
  getUserNotificationsQuerySchema
} from '../controllers/notification.controller';

// Create router
const router = new OpenAPIHono();

// Apply authentication middleware to all routes
router.use('*', authenticate);

// Admin routes - require specific permissions
router.use('/templates/*', permissionMiddleware('notifications:manage-templates'));
router.use('/admin/*', permissionMiddleware('notifications:admin'));
router.use('/tenant/*', permissionMiddleware('notifications:tenant'));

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
      query: getUserNotificationsQuerySchema,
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

// Create a notification (admin only)
router.openapi(
  createRoute({
    method: 'post',
    path: '/admin/create',
    tags: ['Notifications', 'Admin'],
    summary: 'Create notification (Admin)',
    description: 'Creates a new notification for a user or users',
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
        description: 'Notification created successfully',
        content: {
          'application/json': {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: 'Invalid request',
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
      403: {
        description: 'Forbidden - Insufficient permissions',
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
  permissionMiddleware('notifications:create'),
  notificationController.validators.createNotification,
  notificationController.createNotification
);

// Get notification templates (requires template management permission)
router.openapi(
  createRoute({
    method: 'get',
    path: '/templates',
    tags: ['Notifications', 'Templates'],
    summary: 'Get notification templates',
    description: 'Retrieves all notification templates',
    responses: {
      200: {
        description: 'Templates retrieved successfully',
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
      403: {
        description: 'Forbidden - Insufficient permissions',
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
  permissionMiddleware('notifications:view-templates'),
  notificationController.getNotificationTemplates
);

// Create notification template (requires template management permission)
router.openapi(
  createRoute({
    method: 'post',
    path: '/templates',
    tags: ['Notifications', 'Templates'],
    summary: 'Create notification template',
    description: 'Creates a new notification template',
    request: {
      body: {
        content: {
          'application/json': {
            schema: notificationController.createTemplateSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: 'Template created successfully',
        content: {
          'application/json': {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: 'Invalid request',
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
      403: {
        description: 'Forbidden - Insufficient permissions',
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
  permissionMiddleware('notifications:manage-templates'),
  notificationController.validators.createTemplate,
  notificationController.createNotificationTemplate
);

export default router; 