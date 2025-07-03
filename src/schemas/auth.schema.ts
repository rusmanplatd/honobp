import { z } from 'zod';
import { MFAMethod } from '../services/mfa.service';
import { UserSchema, ErrorSchema } from '../utils/openapi';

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
  data: z.object({
    user: userSchema,
    token: z.string(),
  }).optional(),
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
  type: z.enum([MFAMethod.TOTP, MFAMethod.SMS, MFAMethod.BACKUP, MFAMethod.EMAIL, MFAMethod.WEBAUTHN]),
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