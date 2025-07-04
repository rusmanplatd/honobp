import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import * as webPushController from "../controllers/web-push.controller";
import { authenticate as authMiddleware, adminOnly } from "../middlewares/auth";
import { z } from "zod";
import {
  // Import schemas from schema file
  publicKeyResponseSchema,
  subscriptionSchema,
  subscriptionResponseSchema,
  unsubscribeSchema,
  testNotificationResponseSchema,
  vapidKeysResponseSchema,
} from "../schemas/web-push.schema";

const router = new OpenAPIHono();

// Schema definitions
// All schemas moved to controller

// Public routes
router.openapi(
  createRoute({
    method: "get",
    path: "/public-key",
    tags: ["Web Push"],
    summary: "Get VAPID public key",
    description: "Returns the public key needed for web push subscription",
    responses: {
      200: {
        description: "Public key retrieved successfully",
        content: {
          "application/json": {
            schema: publicKeyResponseSchema,
          },
        },
      },
      500: {
        description: "Failed to get public key",
        content: {
          "application/json": {
            schema: publicKeyResponseSchema,
          },
        },
      },
    },
  }),
  webPushController.getPublicKey,
);

// Protected routes
router.use("/*", authMiddleware());

router.openapi(
  createRoute({
    method: "post",
    path: "/subscribe",
    tags: ["Web Push"],
    summary: "Subscribe to push notifications",
    description:
      "Register a new push notification subscription for the authenticated user",
    request: {
      body: {
        content: {
          "application/json": {
            schema: subscriptionSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Subscription stored successfully",
        content: {
          "application/json": {
            schema: subscriptionResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid subscription data",
        content: {
          "application/json": {
            schema: subscriptionResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: subscriptionResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: subscriptionResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  webPushController.subscribe,
);

router.openapi(
  createRoute({
    method: "post",
    path: "/unsubscribe",
    tags: ["Web Push"],
    summary: "Unsubscribe from push notifications",
    description: "Remove a push notification subscription",
    request: {
      body: {
        content: {
          "application/json": {
            schema: unsubscribeSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Unsubscribed successfully",
        content: {
          "application/json": {
            schema: subscriptionResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid endpoint",
        content: {
          "application/json": {
            schema: subscriptionResponseSchema,
          },
        },
      },
      404: {
        description: "Subscription not found",
        content: {
          "application/json": {
            schema: subscriptionResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: subscriptionResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  webPushController.unsubscribe,
);

router.openapi(
  createRoute({
    method: "post",
    path: "/test",
    tags: ["Web Push"],
    summary: "Send test notification",
    description: "Send a test notification to the authenticated user",
    responses: {
      200: {
        description: "Test notification sent successfully",
        content: {
          "application/json": {
            schema: testNotificationResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: testNotificationResponseSchema,
          },
        },
      },
      404: {
        description: "No subscriptions found for this user",
        content: {
          "application/json": {
            schema: testNotificationResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: testNotificationResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  webPushController.sendTestNotification,
);

// Admin routes
router.openapi(
  createRoute({
    method: "post",
    path: "/generate-keys",
    tags: ["Web Push"],
    summary: "Generate new VAPID keys",
    description:
      "Generate new VAPID key pair for web push notifications (admin only)",
    responses: {
      200: {
        description: "VAPID keys generated successfully",
        content: {
          "application/json": {
            schema: vapidKeysResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: vapidKeysResponseSchema,
          },
        },
      },
      403: {
        description: "Forbidden - Admin access required",
        content: {
          "application/json": {
            schema: vapidKeysResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: vapidKeysResponseSchema,
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  }),
  webPushController.generateVapidKeys,
);

// Apply admin middleware to the generate-keys route
router.use("/generate-keys", authMiddleware(), adminOnly());

export default router;
