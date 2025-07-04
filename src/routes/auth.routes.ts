import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { tenantMiddleware } from "../middlewares/tenant";
import { z } from "zod";
import {
  register,
  login,
  refreshToken,
  logout,
  verifyMFA,
  oauthLogin,
  oauthCallback,
  getWebAuthnLoginOptions,
  verifyWebAuthnLogin,
  getUserSessionAnalytics,
  getGlobalSessionAnalytics,
  getUserActiveSessions,
  terminateSession,
  terminateAllOtherSessions,
  detectSuspiciousActivity,
  refreshSession,
} from "../controllers/auth.controller";

// Import schemas from schema files
import {
  registerSchema,
  loginSchema,
  userSchema,
  authResponseSchema,
  errorResponseSchema,
  loginResponseSchema,
  refreshTokenSchema,
  refreshTokenResponseSchema,
  mfaVerificationSchema,
  sessionAnalyticsResponseSchema,
  globalSessionAnalyticsResponseSchema,
  activeSessionsResponseSchema,
  suspiciousActivityResponseSchema,
  refreshSessionSchema,
  refreshSessionResponseSchema,
} from "../schemas/auth.schema";

// Define common schemas for OpenAPI documentation
// All schemas moved to controller

const router = new OpenAPIHono();

// Apply tenant middleware to all routes
router.use("/*", tenantMiddleware());

// Register route
router.openapi(
  createRoute({
    method: "post",
    path: "/register",
    tags: ["Authentication"],
    summary: "Register a new user",
    description: "Create a new user account",
    request: {
      body: {
        content: {
          "application/json": {
            schema: registerSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "User registered successfully",
        content: {
          "application/json": {
            schema: authResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid input or user already exists",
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
  register,
);

// Login route
router.openapi(
  createRoute({
    method: "post",
    path: "/login",
    tags: ["Authentication"],
    summary: "Login",
    description: "Authenticate user and get access token",
    request: {
      body: {
        content: {
          "application/json": {
            schema: loginSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Login successful",
        content: {
          "application/json": {
            schema: loginResponseSchema,
          },
        },
      },
      401: {
        description: "Invalid credentials",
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
  login,
);

// Refresh token route
router.openapi(
  createRoute({
    method: "post",
    path: "/refresh-token",
    tags: ["Authentication"],
    summary: "Refresh access token",
    description: "Get a new access token using a refresh token",
    request: {
      body: {
        content: {
          "application/json": {
            schema: refreshTokenSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Token refreshed successfully",
        content: {
          "application/json": {
            schema: refreshTokenResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid refresh token",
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
  refreshToken,
);

// Logout route
router.openapi(
  createRoute({
    method: "post",
    path: "/logout",
    tags: ["Authentication"],
    summary: "Logout",
    description: "Invalidate the current access token",
    responses: {
      200: {
        description: "Logout successful",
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
    security: [{ bearerAuth: [] }],
  }),
  logout,
);

// Verify MFA route
router.openapi(
  createRoute({
    method: "post",
    path: "/verify-mfa",
    tags: ["Authentication"],
    summary: "Verify MFA code",
    description: "Verify multi-factor authentication code",
    request: {
      body: {
        content: {
          "application/json": {
            schema: mfaVerificationSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "MFA verification successful",
        content: {
          "application/json": {
            schema: authResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid MFA code",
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
  verifyMFA,
);

// OAuth login route
router.openapi(
  createRoute({
    method: "get",
    path: "/oauth/:provider",
    tags: ["Authentication"],
    summary: "OAuth login",
    description: "Initiate OAuth login flow",
    request: {
      params: z.object({
        provider: z
          .string()
          .describe("OAuth provider (e.g., google, facebook, github)"),
      }),
    },
    responses: {
      200: {
        description: "OAuth login initiated",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              redirectUrl: z.string(),
            }),
          },
        },
      },
      400: {
        description: "Invalid provider",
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
  oauthLogin,
);

// OAuth callback route
router.openapi(
  createRoute({
    method: "get",
    path: "/oauth/:provider/callback",
    tags: ["Authentication"],
    summary: "OAuth callback",
    description: "Handle OAuth callback",
    request: {
      params: z.object({
        provider: z
          .string()
          .describe("OAuth provider (e.g., google, facebook, github)"),
      }),
      query: z.object({
        code: z.string().optional(),
        state: z.string().optional(),
        error: z.string().optional(),
      }),
    },
    responses: {
      200: {
        description: "OAuth login successful",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              accessToken: z.string(),
              refreshToken: z.string(),
              user: userSchema,
              isNewUser: z.boolean().optional(),
            }),
          },
        },
      },
      400: {
        description: "Invalid OAuth callback",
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
  oauthCallback,
);

// WebAuthn login options route
router.openapi(
  createRoute({
    method: "post",
    path: "/webauthn/login/options",
    tags: ["Authentication"],
    summary: "Get WebAuthn login options",
    description: "Get WebAuthn authentication options for passwordless login",
    request: {
      body: {
        content: {
          "application/json": {
            schema: z.object({
              email: z.string().email().optional(),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: "WebAuthn login options",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              options: z.any(),
              message: z.string().optional(),
            }),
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
  getWebAuthnLoginOptions,
);

// WebAuthn login verification route
router.openapi(
  createRoute({
    method: "post",
    path: "/webauthn/login/verify",
    tags: ["Authentication"],
    summary: "Verify WebAuthn login",
    description: "Verify WebAuthn authentication for passwordless login",
    request: {
      body: {
        content: {
          "application/json": {
            schema: z.object({
              authenticationResponse: z.any(),
            }),
          },
        },
      },
    },
    responses: {
      200: {
        description: "WebAuthn login successful",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              accessToken: z.string(),
              refreshToken: z.string(),
              user: userSchema,
            }),
          },
        },
      },
      400: {
        description: "Invalid authentication response",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Authentication failed",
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
  verifyWebAuthnLogin,
);

// Session Management Routes

// Get user session analytics
router.openapi(
  createRoute({
    method: "get",
    path: "/sessions/analytics",
    tags: ["Session Management"],
    summary: "Get user session analytics",
    description: "Get analytics for the current user's sessions",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Session analytics retrieved successfully",
        content: {
          "application/json": {
            schema: sessionAnalyticsResponseSchema,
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
  getUserSessionAnalytics,
);

// Get global session analytics (admin only)
router.openapi(
  createRoute({
    method: "get",
    path: "/sessions/analytics/global",
    tags: ["Session Management"],
    summary: "Get global session analytics",
    description: "Get global session analytics across all users (admin only)",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Global session analytics retrieved successfully",
        content: {
          "application/json": {
            schema: globalSessionAnalyticsResponseSchema,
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
      403: {
        description: "Forbidden - Admin access required",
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
  getGlobalSessionAnalytics,
);

// Get user's active sessions
router.openapi(
  createRoute({
    method: "get",
    path: "/sessions/active",
    tags: ["Session Management"],
    summary: "Get active sessions",
    description: "Get all active sessions for the current user",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Active sessions retrieved successfully",
        content: {
          "application/json": {
            schema: activeSessionsResponseSchema,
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
  getUserActiveSessions,
);

// Terminate a specific session
router.openapi(
  createRoute({
    method: "delete",
    path: "/sessions/{sessionId}",
    tags: ["Session Management"],
    summary: "Terminate session",
    description: "Terminate a specific session",
    security: [{ bearerAuth: [] }],
    request: {
      params: z.object({
        sessionId: z.string().describe("Session ID to terminate"),
      }),
    },
    responses: {
      200: {
        description: "Session terminated successfully",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              message: z.string(),
            }),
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
      404: {
        description: "Session not found",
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
  terminateSession,
);

// Terminate all other sessions
router.openapi(
  createRoute({
    method: "delete",
    path: "/sessions/terminate-others",
    tags: ["Session Management"],
    summary: "Terminate all other sessions",
    description: "Terminate all sessions except the current one",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Other sessions terminated successfully",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              message: z.string(),
              data: z.object({
                terminatedCount: z.number(),
              }),
            }),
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
  terminateAllOtherSessions,
);

// Detect suspicious activity
router.openapi(
  createRoute({
    method: "get",
    path: "/sessions/security/suspicious-activity",
    tags: ["Session Management"],
    summary: "Detect suspicious activity",
    description: "Detect suspicious activity for the current session",
    security: [{ bearerAuth: [] }],
    responses: {
      200: {
        description: "Suspicious activity check completed",
        content: {
          "application/json": {
            schema: suspiciousActivityResponseSchema,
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
  detectSuspiciousActivity,
);

// Refresh session tokens
router.openapi(
  createRoute({
    method: "post",
    path: "/sessions/refresh",
    tags: ["Session Management"],
    summary: "Refresh session tokens",
    description: "Refresh access and refresh tokens for the current session",
    request: {
      body: {
        content: {
          "application/json": {
            schema: refreshSessionSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Session tokens refreshed successfully",
        content: {
          "application/json": {
            schema: refreshSessionResponseSchema,
          },
        },
      },
      400: {
        description: "Invalid refresh token",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: "Unauthorized or expired refresh token",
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
  refreshSession,
);

export default router;
