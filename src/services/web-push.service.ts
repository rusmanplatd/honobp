import webPush from "web-push";
import { db } from "../db";
import { notificationWebsocketDevices } from "../db/schema";
import { eq, and } from "drizzle-orm";
import { env } from "../config/env";
import { logger } from "../utils/observability";

// Initialize constants
const vapidPublicKey = env.WEB_PUSH_PUBLIC_KEY || "";
const vapidPrivateKey = env.WEB_PUSH_PRIVATE_KEY || "";
let initialized = false;

// Initialize the web push service
initialize();

/**
 * Initialize the web push service
 */
function initialize(): void {
  if (!vapidPublicKey || !vapidPrivateKey) {
    logger.warn(
      "Web Push VAPID keys not configured. Web push notifications will not work.",
    );
    return;
  }

  try {
    // Set VAPID details
    webPush.setVapidDetails(
      `mailto:${env.SMTP_FROM}`,
      vapidPublicKey,
      vapidPrivateKey,
    );

    initialized = true;
    logger.info("Web Push service initialized successfully");
  } catch (error) {
    logger.error("Failed to initialize Web Push service", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
}

/**
 * Generate VAPID keys
 *
 * Use this method to generate new VAPID keys for your application
 * The keys should be stored securely and added to your environment variables
 */
export function generateVapidKeys(): { publicKey: string; privateKey: string } {
  const vapidKeys = webPush.generateVAPIDKeys();
  return {
    publicKey: vapidKeys.publicKey,
    privateKey: vapidKeys.privateKey,
  };
}

/**
 * Get the VAPID public key
 *
 * This key is sent to clients for subscription
 */
export function getPublicKey(): string {
  return vapidPublicKey;
}

/**
 * Store a push subscription
 *
 * @param userId User ID
 * @param subscription Push subscription object
 * @param userAgent User agent string
 * @returns The stored subscription
 */
export async function storeSubscription(
  userId: string,
  subscription: webPush.PushSubscription,
  userAgent?: string,
): Promise<any> {
  try {
    // Store the subscription in the database
    const result = await db
      .insert(notificationWebsocketDevices)
      .values({
        userId,
        deviceToken: JSON.stringify(subscription),
        deviceType: "web-push",
        deviceName: userAgent || "Web Browser",
        lastActiveAt: new Date(),
      })
      .returning();

    return result[0];
  } catch (error) {
    logger.error("Failed to store push subscription", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
    });
    throw error;
  }
}

/**
 * Remove a push subscription
 *
 * @param endpoint Subscription endpoint
 * @returns Boolean indicating success
 */
export async function removeSubscription(endpoint: string): Promise<boolean> {
  try {
    // Find subscriptions with this endpoint
    const subscriptions = await db
      .select()
      .from(notificationWebsocketDevices)
      .where(and(eq(notificationWebsocketDevices.deviceType, "web-push")));

    // Filter subscriptions by endpoint
    const matchingSubscriptions = subscriptions.filter((sub) => {
      try {
        const parsedToken = JSON.parse(sub.deviceToken);
        return parsedToken.endpoint === endpoint;
      } catch {
        return false;
      }
    });

    if (matchingSubscriptions.length === 0) {
      return false;
    }

    // Delete the subscription
    for (const sub of matchingSubscriptions) {
      await db
        .delete(notificationWebsocketDevices)
        .where(eq(notificationWebsocketDevices.id, sub.id));
    }

    return true;
  } catch (error) {
    logger.error("Failed to remove push subscription", {
      error: error instanceof Error ? error.message : "Unknown error",
      endpoint: endpoint.substring(0, 30) + "...",
    });
    return false;
  }
}

/**
 * Get all subscriptions for a user
 *
 * @param userId User ID
 * @returns Array of push subscriptions
 */
export async function getUserSubscriptions(
  userId: string,
): Promise<webPush.PushSubscription[]> {
  try {
    const devices = await db
      .select()
      .from(notificationWebsocketDevices)
      .where(
        and(
          eq(notificationWebsocketDevices.userId, userId),
          eq(notificationWebsocketDevices.deviceType, "web-push"),
        ),
      );

    // Parse the subscription objects
    return devices
      .map((device) => {
        try {
          return JSON.parse(device.deviceToken);
        } catch {
          return null;
        }
      })
      .filter(Boolean) as webPush.PushSubscription[];
  } catch (error) {
    logger.error("Failed to get user push subscriptions", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
    });
    return [];
  }
}

/**
 * Send a push notification to a subscription
 *
 * @param subscription Push subscription object
 * @param payload Notification payload
 * @returns Boolean indicating success
 */
export async function sendNotification(
  subscription: webPush.PushSubscription,
  payload: {
    title: string;
    body: string;
    icon?: string;
    badge?: string;
    image?: string;
    data?: any;
    actions?: Array<{ action: string; title: string; icon?: string }>;
    tag?: string;
    silent?: boolean;
    renotify?: boolean;
  },
): Promise<boolean> {
  if (!initialized) {
    logger.warn("Web Push service not initialized. Cannot send notification.");
    return false;
  }

  try {
    // Prepare the notification payload
    const notificationPayload = JSON.stringify({
      notification: {
        title: payload.title,
        body: payload.body,
        icon: payload.icon || "/img/notification-icon.png",
        badge: payload.badge || "/img/notification-badge.png",
        image: payload.image,
        data: payload.data || {},
        actions: payload.actions || [],
        requireInteraction: true,
        vibrate: [100, 50, 100],
        tag: payload.tag,
        silent: payload.silent || false,
        renotify: payload.renotify || false,
      },
    });

    // Send the notification
    await webPush.sendNotification(subscription, notificationPayload);

    return true;
  } catch (error) {
    // Handle expired subscriptions
    if (error instanceof webPush.WebPushError && error.statusCode === 410) {
      logger.info("Subscription has expired or is no longer valid", {
        endpoint: subscription.endpoint.substring(0, 30) + "...",
      });

      // Remove the expired subscription
      await removeSubscription(subscription.endpoint);
      return false;
    }

    logger.error("Failed to send push notification", {
      error: error instanceof Error ? error.message : "Unknown error",
      endpoint: subscription.endpoint.substring(0, 30) + "...",
    });
    return false;
  }
}

/**
 * Send a notification to all subscriptions for a user
 *
 * @param userId User ID
 * @param payload Notification payload
 * @returns Object with success and failure counts
 */
export async function sendNotificationToUser(
  userId: string,
  payload: {
    title: string;
    body: string;
    icon?: string;
    badge?: string;
    image?: string;
    data?: any;
    actions?: Array<{ action: string; title: string; icon?: string }>;
    tag?: string;
    silent?: boolean;
    renotify?: boolean;
  },
): Promise<{ success: number; failure: number }> {
  if (!initialized) {
    logger.warn("Web Push service not initialized. Cannot send notification.");
    return { success: 0, failure: 0 };
  }

  try {
    // Get all subscriptions for the user
    const subscriptions = await getUserSubscriptions(userId);

    if (subscriptions.length === 0) {
      return { success: 0, failure: 0 };
    }

    // Send notification to each subscription
    let success = 0;
    let failure = 0;

    for (const subscription of subscriptions) {
      const result = await sendNotification(subscription, payload);
      if (result) {
        success++;
      } else {
        failure++;
      }
    }

    return { success, failure };
  } catch (error) {
    logger.error("Failed to send push notification to user", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
    });
    return { success: 0, failure: 1 };
  }
}
