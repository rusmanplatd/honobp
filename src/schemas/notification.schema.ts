import { z } from "zod";
import { NotificationChannel } from "../services/notification.service";
import { NotificationType } from "../types/notification";
import { NotificationSchema, PaginationSchema } from "../utils/openapi";

// Validation schemas
export const createNotificationSchema = z.object({
  title: z.string().min(1).max(255),
  content: z.string().min(1),
  type: z.enum([
    NotificationType.INFO,
    NotificationType.WARNING,
    NotificationType.ERROR,
    NotificationType.SUCCESS,
  ]),
  channels: z
    .array(
      z.enum([
        NotificationChannel.EMAIL,
        NotificationChannel.SMS,
        NotificationChannel.PUSH,
        NotificationChannel.IN_APP,
      ]),
    )
    .optional(),
  metadata: z.record(z.unknown()).optional(),
  expiresAt: z.string().datetime().optional(),
});

export const updateNotificationSchema = createNotificationSchema.partial();

export const notificationIdSchema = z.object({
  id: z.string().min(1, "Notification ID is required"),
});

export const markAsReadSchema = z.object({
  notificationIds: z.array(z.string().min(1, "Notification ID is required")),
});

export const createTemplateSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  type: z.enum(["email", "sms", "in-app"]),
  subject: z.string().max(255).optional(),
  content: z.string().min(1),
  variables: z.array(z.string()).optional(),
  isSystem: z.boolean().optional(),
});

export const updateTemplateSchema = createTemplateSchema.partial();

export const templateIdSchema = z.object({
  id: z.string().min(1, "Template ID is required"),
});

export const notificationPreferenceSchema = z.object({
  userId: z.string().min(1, "User ID is required"),
  deviceName: z.string().optional(),
  deviceType: z.string().optional(),
  channels: z
    .array(
      z.enum([
        NotificationChannel.EMAIL,
        NotificationChannel.SMS,
        NotificationChannel.PUSH,
        NotificationChannel.IN_APP,
      ]),
    )
    .optional(),
  types: z
    .array(
      z.enum([
        NotificationType.INFO,
        NotificationType.WARNING,
        NotificationType.ERROR,
        NotificationType.SUCCESS,
      ]),
    )
    .optional(),
  settings: z.record(z.unknown()).optional(),
});

export const updatePreferenceSchema = notificationPreferenceSchema.partial();

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(["createdAt", "updatedAt", "title", "type"]).optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

// Response schemas
export const notificationResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    id: z.string(),
    title: z.string(),
    content: z.string(),
    type: z.string(),
    channels: z.array(z.string()),
    metadata: z.record(z.unknown()).nullable(),
    isRead: z.boolean(),
    createdAt: z.string(),
    updatedAt: z.string(),
    expiresAt: z.string().nullable(),
  }),
});

export const notificationsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(notificationResponseSchema.shape.data),
  pagination: z
    .object({
      page: z.number(),
      limit: z.number(),
      total: z.number(),
      totalPages: z.number(),
    })
    .optional(),
});

export const templateResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    id: z.string(),
    name: z.string(),
    description: z.string().nullable(),
    type: z.string(),
    subject: z.string().nullable(),
    content: z.string(),
    variables: z.array(z.string()),
    isSystem: z.boolean(),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
});

export const templatesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(templateResponseSchema.shape.data),
});

export const errorResponseSchema = z.object({
  success: z.boolean().default(false),
  message: z.string(),
  errors: z.array(z.string()).optional(),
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
  channels: z
    .array(
      z.enum([
        NotificationChannel.EMAIL,
        NotificationChannel.SMS,
        NotificationChannel.PUSH,
        NotificationChannel.IN_APP,
        NotificationChannel.WEBSOCKET,
      ]),
    )
    .optional(),
  metadata: z.record(z.any()).optional(),
});

// Query parameter schema for getUserNotifications
export const getUserNotificationsQuerySchema = z.object({
  limit: z.string().regex(/^\d+$/).optional(),
  offset: z.string().regex(/^\d+$/).optional(),
  includeRead: z
    .string()
    .regex(/^(true|false)$/)
    .optional(),
});

// Send batch notification schema
export const batchNotificationRequestSchema = z.object({
  userIds: z.array(z.string().length(26)).min(1).max(1000),
  title: z.string().min(1).max(255),
  content: z.string().min(1),
  type: z
    .enum([
      NotificationType.INFO,
      NotificationType.WARNING,
      NotificationType.ERROR,
      NotificationType.SUCCESS,
    ])
    .default(NotificationType.INFO),
  channels: z
    .array(
      z.enum([
        NotificationChannel.EMAIL,
        NotificationChannel.SMS,
        NotificationChannel.PUSH,
        NotificationChannel.IN_APP,
        NotificationChannel.WEBSOCKET,
      ]),
    )
    .default([NotificationChannel.IN_APP, NotificationChannel.WEBSOCKET]),
  metadata: z.record(z.any()).optional(),
  templateId: z.string().length(26).optional(),
  expiresAt: z.string().datetime().optional(),
});

// Targeted notification schema
export const targetedNotificationRequestSchema = z.object({
  title: z.string().min(1).max(255),
  content: z.string().min(1),
  type: z
    .enum([
      NotificationType.INFO,
      NotificationType.WARNING,
      NotificationType.ERROR,
      NotificationType.SUCCESS,
    ])
    .default(NotificationType.INFO),
  channels: z
    .array(
      z.enum([
        NotificationChannel.EMAIL,
        NotificationChannel.SMS,
        NotificationChannel.PUSH,
        NotificationChannel.IN_APP,
        NotificationChannel.WEBSOCKET,
      ]),
    )
    .default([NotificationChannel.IN_APP, NotificationChannel.WEBSOCKET]),
  metadata: z.record(z.any()).optional(),
  templateId: z.string().length(26).optional(),
  expiresAt: z.string().datetime().optional(),
  activityFilter: z.object({
    lastActiveAfter: z.string().datetime().optional(),
    lastActiveBefore: z.string().datetime().optional(),
    hasLoggedInSince: z.string().datetime().optional(),
    hasNotLoggedInSince: z.string().datetime().optional(),
    withPermission: z.string().optional(),
    withRole: z.string().length(26).optional(),
  }),
});

export const targetedNotificationResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    success: z.number(),
    failed: z.number(),
    total: z.number(),
  }),
});

export const batchNotificationResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    success: z.number(),
    failed: z.number(),
  }),
});

// Analytics schemas
export const analyticsTimeRangeSchema = z.object({
  start: z.string().datetime().optional(),
  end: z.string().datetime().optional(),
});

export const analyticsFiltersSchema = z.object({
  channels: z.string().optional(),
  userIds: z.string().optional(),
  tenantIds: z.string().optional(),
  notificationTypes: z.string().optional(),
});

export const recordEventSchema = z.object({
  event: z.enum([
    "sent",
    "delivered",
    "opened",
    "clicked",
    "failed",
    "bounced",
    "unsubscribed",
  ]),
  notificationId: z.string().length(26),
  channel: z.enum([
    NotificationChannel.EMAIL,
    NotificationChannel.SMS,
    NotificationChannel.PUSH,
    NotificationChannel.IN_APP,
    NotificationChannel.WEBSOCKET,
  ]),
  metadata: z.record(z.any()).optional(),
});

export const analyticsDashboardResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    realTime: z.any(),
    analytics: z.any(),
    insights: z.array(z.any()),
    lastUpdated: z.string().datetime(),
  }),
});

export const analyticsReportResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    timeRange: z.object({
      start: z.string().datetime(),
      end: z.string().datetime(),
    }),
    overview: z.any(),
    channelPerformance: z.array(z.any()),
    userEngagement: z.any(),
    deliveryTrends: z.any(),
    contentPerformance: z.any(),
    insights: z.array(z.any()),
    recommendations: z.array(z.string()),
    generatedAt: z.string().datetime(),
    generationTime: z.number(),
  }),
});

export const realTimeMetricsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    timestamp: z.string().datetime(),
    ratesPerMinute: z.object({
      sent: z.number(),
      delivered: z.number(),
      opened: z.number(),
      failed: z.number(),
    }),
    activeChannels: z.array(z.any()),
    topContent: z.array(z.any()),
    systemHealth: z.any(),
    alerts: z.array(z.any()),
  }),
});

export const insightsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    insights: z.array(
      z.object({
        type: z.string(),
        severity: z.enum(["low", "medium", "high"]),
        title: z.string(),
        description: z.string(),
        impact: z.number(),
        confidence: z.number(),
        actionable: z.boolean(),
        recommendations: z.array(z.string()).optional(),
        metadata: z.record(z.any()),
      }),
    ),
  }),
});
