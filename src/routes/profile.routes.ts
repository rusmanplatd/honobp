import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import {
  getProfile,
  updateProfile,
  changeProfilePicture,
} from "../controllers/profile.controller";
import {
  profileSchema,
  profileResponseSchema,
  errorResponseSchema,
} from "../schemas/profile.schema";
import { authMiddleware } from "../middlewares/auth";
import { tenantMiddleware } from "../middlewares/tenant";
import { z } from "zod";

const router = new OpenAPIHono();

// Apply tenant middleware
router.use("/*", tenantMiddleware());

// Apply authentication middleware to all routes
router.use("/*", authMiddleware());

// Get user profile
router.openapi(
  createRoute({
    method: "get",
    path: "/",
    tags: ["Profile"],
    summary: "Get user profile",
    description: "Get current user profile information",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "User profile retrieved successfully",
        content: {
          "application/json": {
            schema: profileResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  getProfile,
);

// Update user profile
router.openapi(
  createRoute({
    method: "put",
    path: "/",
    tags: ["Profile"],
    summary: "Update user profile",
    description: "Update current user profile information",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: profileSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Profile updated successfully",
        content: {
          "application/json": {
            schema: profileResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid input",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      409: {
        description: "Email already in use",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  updateProfile,
);

// Update profile picture
router.openapi(
  createRoute({
    method: "put",
    path: "/picture",
    tags: ["Profile"],
    summary: "Update profile picture",
    description: "Update user profile picture",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: z.object({
              avatarUrl: z.string().url(),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: "Profile picture updated successfully",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              message: z.string(),
              data: z.object({
                avatarUrl: z.string(),
              }),
            }),
          },
        },
      },
      400: {
        description: "Invalid input",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: "Server error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  changeProfilePicture,
);

export default router;
