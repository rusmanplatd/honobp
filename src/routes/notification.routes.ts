import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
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
  async (c) => {
    const page = parseInt(c.req.query('page') || '1', 10);
    const limit = parseInt(c.req.query('limit') || '10', 10);
    const read = c.req.query('read');
    
    return c.json({
      success: true,
      data: [
        {
          id: 1,
          userId: 1,
          title: 'Welcome',
          message: 'Welcome to the platform',
          type: 'info',
          read: false,
          createdAt: new Date().toISOString(),
          readAt: null
        }
      ],
      pagination: {
        page: page,
        limit: limit,
        total: 1,
        totalPages: 1
      }
    });
  }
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
  async (c) => {
    return c.json({
      success: true,
      count: 1
    });
  }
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
  async (c) => {
    const id = c.req.param('id');
    return c.json({
      success: true,
      message: `Notification ${id} marked as read`
    });
  }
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
  async (c) => {
    return c.json({
      success: true,
      message: 'All notifications marked as read'
    });
  }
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
  async (c) => {
    const id = c.req.param('id');
    return c.json({
      success: true,
      message: `Notification ${id} deleted`
    });
  }
);

// Send notification (admin only)
notificationRouter.use('/send', permissionMiddleware('notifications:send'));
notificationRouter.openapi(
  createRoute({
    method: 'post',
    path: '/send',
    tags: ['Notifications'],
    summary: 'Send notification',
    description: 'Sends a notification to a user or multiple users',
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
      200: {
        description: 'Notification sent',
        content: {
          'application/json': {
            schema: successResponseSchema,
          },
        },
      },
      400: {
        description: 'Invalid input',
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
  async (c) => {
    const data = await c.req.json();
    return c.json({
      success: true,
      message: 'Notification sent successfully'
    });
  }
);

export default notificationRouter; 