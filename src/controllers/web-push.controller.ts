import type { Context } from "hono";
import * as webPushService from "../services/web-push.service";
import { logger } from "../utils/observability";
import { getUserFromContext } from "../utils/requestUtils";
import { validateRequestAndThrow } from "../utils/validator";
import {
  publicKeyResponseSchema,
  subscriptionSchema,
  subscriptionResponseSchema,
  unsubscribeSchema,
  testNotificationSchema,
  testNotificationResponseSchema,
  vapidKeysResponseSchema,
} from "../schemas/web-push.schema";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  badRequestResponse,
  unauthorizedResponse,
  handleControllerError,
} from "../utils/responseUtils";

/**
 * Get the VAPID public key
 */
export async function getPublicKey(c: Context) {
  try {
    const publicKey = webPushService.getPublicKey();

    if (!publicKey) {
      return errorResponse(c, "Web Push is not configured", 500);
    }

    return successResponse(c, { publicKey });
  } catch (error) {
    return handleControllerError(c, error, "getting public key");
  }
}

/**
 * Subscribe to push notifications
 */
export async function subscribe(c: Context) {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return unauthorizedResponse(c);
    }

    const { subscription } = await validateRequestAndThrow(
      c,
      subscriptionSchema,
    );

    // Get user agent for device name
    const userAgent = c.req.header("user-agent") || undefined;

    // Store the subscription
    const result = await webPushService.storeSubscription(
      user.id,
      subscription,
      userAgent,
    );

    return successResponse(c, {
      message: "Subscription stored successfully",
      id: result.id,
    });
  } catch (error) {
    return handleControllerError(c, error, "subscribing to push notifications");
  }
}

/**
 * Unsubscribe from push notifications
 */
export async function unsubscribe(c: Context) {
  try {
    const { endpoint } = await validateRequestAndThrow(c, unsubscribeSchema);

    // Remove the subscription
    const result = await webPushService.removeSubscription(endpoint);

    if (result) {
      return successResponse(c, {
        message: "Unsubscribed successfully",
      });
    } else {
      return notFoundResponse(c, "Subscription not found");
    }
  } catch (error) {
    return handleControllerError(
      c,
      error,
      "unsubscribing from push notifications",
    );
  }
}

/**
 * Send a test notification
 */
export async function sendTestNotification(c: Context) {
  try {
    const user = await getUserFromContext(c);
    if (!user) {
      return unauthorizedResponse(c);
    }

    // Get custom notification data from request if provided, use defaults if validation fails
    let notificationData = await validateRequestAndThrow(
      c,
      testNotificationSchema,
    );
    const { title, body, image, actions } = notificationData;

    // Send test notification to the user
    const result = await webPushService.sendNotificationToUser(user.id, {
      title: title || "Test Notification",
      body: body || "This is a test notification from the web push server.",
      icon: "/img/notification-icon.png",
      image: image, // Support for rich notification with image
      data: {
        url: "/notifications",
        timestamp: new Date().toISOString(),
      },
      actions: actions || [
        {
          action: "view",
          title: "View All",
        },
        {
          action: "dismiss",
          title: "Dismiss",
        },
      ],
      tag: "test-notification", // Group test notifications
    });

    if (result.success > 0) {
      return successResponse(c, {
        message: `Sent ${result.success} notification(s) successfully`,
        ...result,
      });
    } else if (result.success === 0 && result.failure === 0) {
      return notFoundResponse(c, "No subscriptions found for this user");
    } else {
      return errorResponse(c, "Failed to send notifications", 500);
    }
  } catch (error) {
    return handleControllerError(c, error, "sending test notification");
  }
}

/**
 * Generate new VAPID keys (admin only)
 */
export async function generateVapidKeys(c: Context) {
  try {
    // This should be restricted to admins only
    const keys = webPushService.generateVapidKeys();

    return successResponse(c, {
      message: "VAPID keys generated successfully",
      publicKey: keys.publicKey,
      privateKey: keys.privateKey,
    });
  } catch (error) {
    return handleControllerError(c, error, "generating VAPID keys");
  }
}
