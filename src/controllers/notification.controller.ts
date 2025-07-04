import type { Context } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import * as notificationService from "../services/notification.service";
import {
  NotificationChannel,
  notificationAnalytics,
} from "../services/notification.service";
import { NotificationType, NotificationStatus } from "../types/notification";
import { getTenantId } from "../utils/tenantUtils";
import { validateRequestAndThrow } from "../utils/validator";
import { getUserFromContext } from "../utils/requestUtils";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  handleControllerError,
  badRequestResponse,
  unauthorizedResponse,
} from "../utils/responseUtils";
import {
  NotificationSchema,
  NotificationChannelSchema,
  NotificationPreferenceSchema,
  ErrorSchema,
  PaginationSchema,
} from "../utils/openapi";
import {
  createNotificationSchema,
  updateNotificationPreferenceSchema,
  createTemplateSchema,
  updateTemplateSchema,
  websocketDeviceSchema,
  notificationSchema,
  notificationListResponseSchema,
  notificationCountResponseSchema,
  unreadCountResponseSchema,
  successResponseSchema,
  notificationPreferenceSchema,
  notificationPreferenceResponseSchema,
  createTenantNotificationSchema,
  notificationIdSchema,
  paginationSchema,
  getUserNotificationsQuerySchema,
  batchNotificationRequestSchema,
  targetedNotificationRequestSchema,
  targetedNotificationResponseSchema,
  batchNotificationResponseSchema,
  analyticsTimeRangeSchema,
  analyticsFiltersSchema,
  recordEventSchema,
  analyticsDashboardResponseSchema,
  analyticsReportResponseSchema,
  realTimeMetricsResponseSchema,
  insightsResponseSchema,
} from "../schemas/notification.schema";

/**
 * Get current user ID from the context
 */
async function getCurrentUserId(c: Context): Promise<string | null> {
  const user = await getUserFromContext(c);
  return user?.id || null;
}

/**
 * Get user's notifications with pagination
 */
export async function getUserNotifications(c: Context) {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return unauthorizedResponse(c);
    }

    const {
      limit = "10",
      offset = "0",
      includeRead = "false",
    } = await validateRequestAndThrow(c, getUserNotificationsQuerySchema);

    // Get notifications
    const { notifications, total } =
      await notificationService.getUserNotifications(
        user.id,
        parseInt(limit),
        parseInt(offset),
        includeRead === "true",
      );

    // Get unread count
    const unreadCount = await notificationService.getUnreadNotificationCount(
      user.id,
    );

    return successResponse(c, {
      notifications,
      total,
      unreadCount,
      pagination: {
        limit: parseInt(limit),
        offset: parseInt(offset),
        includeRead: includeRead === "true",
      },
    });
  } catch (error) {
    return handleControllerError(c, error, "user notifications");
  }
}

/**
 * Get count of unread notifications for the current user
 */
export async function getUnreadCount(c: Context) {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return unauthorizedResponse(c);
    }

    const unreadCount = await notificationService.getUnreadCount(user.id);

    return successResponse(c, {
      unreadCount,
    });
  } catch (error) {
    return handleControllerError(c, error, "unread notification count");
  }
}

/**
 * Mark a notification as read
 */
export async function markAsRead(c: Context) {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return unauthorizedResponse(c);
    }

    const { id } = await validateRequestAndThrow(c, notificationIdSchema);

    const success = await notificationService.markAsRead(id, user.id);

    if (!success) {
      return notFoundResponse(c, "Notification not found");
    }

    return successResponse(c, {
      message: "Notification marked as read",
    });
  } catch (error) {
    return handleControllerError(c, error, "mark notification as read");
  }
}

/**
 * Mark all notifications as read for the current user
 */
export async function markAllAsRead(c: Context) {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return unauthorizedResponse(c);
    }

    const count = await notificationService.markAllAsRead(user.id);

    return successResponse(c, {
      message: `Marked ${count} notifications as read`,
      count,
    });
  } catch (error) {
    return handleControllerError(c, error, "mark all notifications as read");
  }
}

/**
 * Delete a specific notification
 */
export async function deleteNotification(c: Context) {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return unauthorizedResponse(c);
    }

    const { id } = await validateRequestAndThrow(c, notificationIdSchema);

    const success = await notificationService.deleteNotification(id, user.id);

    if (!success) {
      return notFoundResponse(c, "Notification not found");
    }

    return successResponse(c, {
      message: "Notification deleted",
    });
  } catch (error) {
    return handleControllerError(c, error, "delete notification");
  }
}

/**
 * Delete all notifications for the current user
 */
export async function deleteAllNotifications(c: Context) {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return unauthorizedResponse(c);
    }

    const count = await notificationService.deleteAllNotifications(user.id);

    return successResponse(c, {
      message: `Deleted ${count} notifications`,
      count,
    });
  } catch (error) {
    return handleControllerError(c, error, "delete all notifications");
  }
}

/**
 * Create a new notification
 */
export async function createNotification(c: Context) {
  try {
    const tenantId = getTenantId(c);
    const userId = await getCurrentUserId(c);
    const data = await validateRequestAndThrow(c, createNotificationSchema);

    if (!userId) {
      return unauthorizedResponse(c, "User authentication required");
    }

    const notification = await notificationService.createNotification(
      userId,
      data.title,
      data.content,
      data.type,
      { ...data.metadata, tenantId },
      true,
    );

    if (!notification) {
      return errorResponse(c, "Failed to create notification", 500);
    }

    return successResponse(c, notification, 201);
  } catch (error) {
    return handleControllerError(c, error, "create notification");
  }
}

/**
 * Get notification templates for the current tenant
 */
export async function getNotificationTemplates(c: Context) {
  try {
    const tenantId = getTenantId(c);

    const templates =
      await notificationService.getNotificationTemplates(tenantId);

    return successResponse(c, templates);
  } catch (error) {
    return handleControllerError(c, error, "notification templates");
  }
}

// Create notification template
export async function createNotificationTemplate(c: Context) {
  try {
    const tenantId = getTenantId(c);
    const data = await validateRequestAndThrow(c, createTemplateSchema);

    const template = await notificationService.createNotificationTemplate({
      ...data,
      tenantId,
    });

    if (!template) {
      return errorResponse(c, "Failed to create notification template", 500);
    }

    return successResponse(c, template, 201);
  } catch (error) {
    return handleControllerError(c, error, "create notification template");
  }
}

// Update notification preferences
export const updateNotificationPreferences = async (c: Context) => {
  try {
    const userId = await getCurrentUserId(c);
    const tenantId = getTenantId(c);

    if (!userId) {
      return unauthorizedResponse(c);
    }

    const data = await validateRequestAndThrow(
      c,
      updateNotificationPreferenceSchema,
    );

    const preference = await notificationService.updateNotificationPreferences(
      userId,
      data.category,
      data.channels,
      data.enabled,
      tenantId,
    );

    if (!preference) {
      return errorResponse(c, "Failed to update preferences", 500);
    }

    return successResponse(c, preference);
  } catch (error) {
    return handleControllerError(c, error, "update notification preferences");
  }
};

// Get notification preferences
export const getNotificationPreferences = async (c: Context) => {
  try {
    const userId = await getCurrentUserId(c);
    const tenantId = getTenantId(c);

    if (!userId) {
      return unauthorizedResponse(c, "Unauthorized");
    }

    const preferences =
      await notificationService.getUserNotificationPreferences(
        userId,
        tenantId,
      );

    return successResponse(c, preferences);
  } catch (error) {
    return handleControllerError(c, error, "notification preferences");
  }
};

/**
 * Get notification analytics dashboard data
 */
export const getAnalyticsDashboard = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return unauthorizedResponse(c);
    }

    // Validate time range using the zValidator middleware
    // The actual validation happens in the route definition using validators.analyticsTimeRange
    const { start, end } = c.req.valid("query");

    let timeRange;
    if (start && end) {
      timeRange = {
        start: new Date(start),
        end: new Date(end),
      };
    }

    const dashboardData =
      await notificationAnalytics.getDashboardData(timeRange);

    return successResponse(c, dashboardData);
  } catch (error) {
    return handleControllerError(c, error, "analytics dashboard");
  }
};

/**
 * Get real-time notification metrics
 */
export const getRealTimeMetrics = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return unauthorizedResponse(c, "Unauthorized");
    }

    const metrics = await notificationAnalytics.getRealTimeMetrics();

    return successResponse(c, metrics);
  } catch (error) {
    return handleControllerError(c, error, "real-time metrics");
  }
};

/**
 * Generate analytics report
 */
export const generateAnalyticsReport = async (c: Context) => {
  try {
    // Get user from context
    const userId = await getCurrentUserId(c);
    if (!userId) {
      return unauthorizedResponse(c);
    }

    // Validate time range and filters
    // The actual validation happens in the route definition using validators.analyticsTimeRange and validators.analyticsFilters
    const timeRangeParams = c.req.valid("query");

    if (!timeRangeParams.start || !timeRangeParams.end) {
      return badRequestResponse(c, "Start and end dates are required");
    }

    const timeRange = {
      start: new Date(timeRangeParams.start),
      end: new Date(timeRangeParams.end),
    };

    // Get filter params
    const filterParams = c.req.valid("query");

    // Process filters
    const filters = {
      channels: filterParams.channels?.split(","),
      userIds: filterParams.userIds?.split(","),
      tenantIds: filterParams.tenantIds?.split(","),
      notificationTypes: filterParams.notificationTypes?.split(","),
    };

    const report = await notificationAnalytics.generateAnalyticsReport(
      timeRange,
      filters,
    );

    return successResponse(c, report);
  } catch (error) {
    return handleControllerError(c, error, "analytics report");
  }
};

/**
 * Get notification insights
 */
export const getNotificationInsights = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return unauthorizedResponse(c, "Unauthorized");
    }

    const startDate = c.req.query("start");
    const endDate = c.req.query("end");

    if (!startDate || !endDate) {
      return badRequestResponse(c, "Start and end dates are required");
    }

    const timeRange = {
      start: new Date(startDate),
      end: new Date(endDate),
    };

    const insights = await notificationAnalytics.generateInsights(timeRange);

    return successResponse(c, { insights });
  } catch (error) {
    return handleControllerError(c, error, "notification insights");
  }
};

/**
 * Record notification event for analytics
 */
export const recordNotificationEvent = async (c: Context) => {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return unauthorizedResponse(c);
    }

    const { event, notificationId, channel, metadata } =
      await validateRequestAndThrow(c, recordEventSchema);

    await notificationAnalytics.recordEvent(event, {
      userId: user.id,
      notificationId,
      channel,
      ...metadata,
    });

    return successResponse(c, {
      message: "Event recorded successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "record notification event");
  }
};

// Export validators
export const validators = {
  getUserNotifications: zValidator("query", paginationSchema),
  notificationId: zValidator("param", notificationIdSchema),
  createNotification: zValidator("json", createNotificationSchema),
  createTemplate: zValidator("json", createTemplateSchema),
  analyticsTimeRange: zValidator("query", analyticsTimeRangeSchema),
  analyticsFilters: zValidator("query", analyticsFiltersSchema),
  recordEvent: zValidator("json", recordEventSchema),
};
