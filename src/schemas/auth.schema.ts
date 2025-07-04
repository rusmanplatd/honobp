import { z } from "zod";
import { MFAMethod } from "../services/mfa.service";
import { UserSchema, ErrorSchema } from "../utils/openapi";

// Validation schemas
export const registerSchema = z.object({
  name: z.string().min(3).max(255),
  email: z.string().email(),
  password: z.string().min(6),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  rememberDevice: z.boolean().optional().default(false),
});

// OpenAPI schemas
export const userSchema = UserSchema.pick({
  id: true,
  name: true,
  email: true,
});

export const authResponseSchema = z.object({
  success: z.boolean(),
  data: z
    .object({
      user: userSchema,
      token: z.string(),
    })
    .optional(),
  accessToken: z.string().optional(),
  user: userSchema.optional(),
  message: z.string().optional(),
});

export const errorResponseSchema = ErrorSchema;

// Add login response schema
export const loginResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
  accessToken: z.string().optional(),
  refreshToken: z.string().optional(),
  user: userSchema.optional(),
  rememberDeviceToken: z.string().nullable().optional(),
  requireMFA: z.boolean().optional(),
  mfaMethods: z.array(z.string()).optional(),
  mfaToken: z.string().optional(),
  riskFactors: z.record(z.any()).optional(),
});

// Add MFA verification schema
export const mfaVerificationSchema = z.object({
  type: z.enum([
    MFAMethod.TOTP,
    MFAMethod.SMS,
    MFAMethod.BACKUP,
    MFAMethod.EMAIL,
    MFAMethod.WEBAUTHN,
  ]),
  code: z.string(),
  sessionToken: z.string(),
});

// Add MFA session response schema
export const mfaSessionResponseSchema = z.object({
  success: z.boolean(),
  requiresMFA: z.boolean(),
  sessionToken: z.string().optional(),
  methods: z.array(z.string()).optional(),
  message: z.string().optional(),
});

// Add refresh token schema
export const refreshTokenSchema = z.object({
  refreshToken: z.string(),
});

// Add refresh token response schema
export const refreshTokenResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    token: z.string(),
    refreshToken: z.string(),
    expiresAt: z.string(),
  }),
});

// Session analytics schemas
export const sessionAnalyticsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    totalSessions: z.number(),
    averageDuration: z.number(),
    longestSession: z.number(),
    shortestSession: z.number(),
    sessionsByDevice: z.record(z.number()),
    sessionsByTrustLevel: z.record(z.number()),
    mfaVerifiedSessions: z.number(),
    suspiciousSessions: z.number(),
  }),
});

export const globalSessionAnalyticsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    totalActiveSessions: z.number(),
    uniqueUsers: z.number(),
    uniqueDevices: z.number(),
    averageSessionDuration: z.number(),
    sessionsByTrustLevel: z.record(z.number()),
    sessionsByPlatform: z.record(z.number()),
    suspiciousSessionsCount: z.number(),
    highRiskSessionsCount: z.number(),
    mfaVerifiedSessions: z.number(),
    lastUpdated: z.string().datetime(),
  }),
});

export const activeSessionsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    sessions: z.array(
      z.object({
        sessionId: z.string(),
        deviceInfo: z.object({
          platform: z.string().optional(),
          browser: z.string().optional(),
          isMobile: z.boolean(),
          ipAddress: z.string(),
          location: z
            .object({
              country: z.string().optional(),
              region: z.string().optional(),
              city: z.string().optional(),
            })
            .optional(),
        }),
        securityContext: z.object({
          riskScore: z.number(),
          trustLevel: z.enum(["low", "medium", "high"]),
          mfaVerified: z.boolean(),
          suspiciousActivity: z.boolean(),
        }),
        createdAt: z.string().datetime(),
        lastActivity: z.string().datetime(),
      }),
    ),
  }),
});

export const suspiciousActivityResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    alerts: z.array(
      z.object({
        type: z.string(),
        severity: z.enum(["low", "medium", "high", "critical"]),
        description: z.string(),
        sessionId: z.string(),
        data: z.record(z.any()),
      }),
    ),
  }),
});

export const refreshSessionSchema = z.object({
  refreshToken: z.string(),
});

export const refreshSessionResponseSchema = z.object({
  success: z.boolean(),
  data: z
    .object({
      accessToken: z.string(),
      refreshToken: z.string(),
      expiresIn: z.number(),
      tokenType: z.literal("Bearer"),
    })
    .optional(),
  message: z.string().optional(),
});
