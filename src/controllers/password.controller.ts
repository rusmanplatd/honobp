import type { Context } from 'hono';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { PasswordService } from '../services/password.service';
import { UserService } from '../services/user.service';
import { env } from '../config/env';
import { logger } from '../utils/observability';
import { getClientIp } from '../utils/requestUtils';
import { authenticate } from '../middlewares/auth';

const passwordService = new PasswordService({
  minLength: parseInt(env.PASSWORD_MIN_LENGTH),
  requireUppercase: env.PASSWORD_REQUIRE_UPPERCASE === 'true',
  requireLowercase: env.PASSWORD_REQUIRE_LOWERCASE === 'true',
  requireNumbers: env.PASSWORD_REQUIRE_NUMBERS === 'true',
  requireSpecialChars: env.PASSWORD_REQUIRE_SPECIAL === 'true',
  maxAge: parseInt(env.PASSWORD_MAX_AGE),
  preventReuse: parseInt(env.PASSWORD_PREVENT_REUSE),
  lockoutThreshold: parseInt(env.PASSWORD_LOCKOUT_THRESHOLD),
  lockoutDuration: parseInt(env.PASSWORD_LOCKOUT_DURATION),
  checkBreachedPasswords: env.PASSWORD_CHECK_BREACHED === 'true',
  minEntropy: parseInt(env.PASSWORD_MIN_ENTROPY),
});

const userService = new UserService();

// Schema definitions
export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string(),
  password: z.string(),
  confirmPassword: z.string(),
}).refine(data => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

export const changePasswordSchema = z.object({
  currentPassword: z.string(),
  newPassword: z.string(),
  confirmPassword: z.string(),
}).refine(data => data.newPassword === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

export const responseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  errors: z.array(z.string()).optional(),
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  errors: z.array(z.string()).optional(),
});

// Create password routes
