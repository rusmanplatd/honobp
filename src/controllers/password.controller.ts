import type { Context } from 'hono';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import * as passwordService from '../services/password.service';
import * as userService from '../services/user.service';
import { env } from '../config/env';
import { logger } from '../utils/observability';
import { getClientIp } from '../utils/requestUtils';
import { authenticate } from '../middlewares/auth';
import { HTTPException } from 'hono/http-exception';

// Password policy configuration from environment variables
const passwordPolicy = {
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
};

// Schema definitions
export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const requestResetSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string(),
  password: z.string().min(8),
  confirmPassword: z.string().min(8),
}).refine(data => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

export const verifyTokenSchema = z.object({
  token: z.string(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string(),
  newPassword: z.string().min(8),
  confirmPassword: z.string().min(8),
}).refine(data => data.newPassword === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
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

// Request password reset
export async function requestReset(c: Context) {
  try {
    const { email } = await c.req.json();
    
    // Get base URL from request
    const baseUrl = new URL(c.req.url).origin;
    
    // Create reset token
    const token = await passwordService.createPasswordResetToken(email);
    
    if (!token) {
      // Always return success even if email doesn't exist to prevent user enumeration
      return c.json({
        success: true,
        message: "If your email is registered, you will receive password reset instructions"
      });
    }
    
    // Build reset URL
    const resetUrl = `${baseUrl}/reset-password?token=${token}`;
    
    // Send reset email
    await passwordService.sendPasswordResetEmail(email, resetUrl);
    
    return c.json({
      success: true,
      message: "If your email is registered, you will receive password reset instructions"
    });
  } catch (error) {
    logger.error('Password reset request error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: "Failed to process password reset request"
    }, 500);
  }
}

// Verify reset token
export async function verifyToken(c: Context) {
  try {
    const { token } = await c.req.json();
    
    const userId = await passwordService.verifyPasswordResetToken(token);
    
    if (!userId) {
      return c.json({
        success: false,
        message: "Invalid or expired token"
      }, 400);
    }
    
    return c.json({
      success: true,
      message: "Token is valid"
    });
  } catch (error) {
    logger.error('Token verification error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: "Failed to verify token"
    }, 500);
  }
}

// Reset password with token
export async function resetPassword(c: Context) {
  try {
    const { token, password, confirmPassword } = await c.req.json();
    
    if (password !== confirmPassword) {
      return c.json({
        success: false,
        message: "Passwords don't match"
      }, 400);
    }
    
    // Validate password against policy
    const validation = await passwordService.validatePassword(password, passwordPolicy);
    if (!validation.valid) {
      return c.json({
        success: false,
        message: "Password doesn't meet requirements",
        errors: validation.errors
      }, 400);
    }
    
    // Reset password
    const success = await passwordService.resetPasswordWithToken(token, password);
    
    if (!success) {
      return c.json({
        success: false,
        message: "Invalid or expired token"
      }, 400);
    }
    
    return c.json({
      success: true,
      message: "Password has been reset successfully"
    });
  } catch (error) {
    logger.error('Password reset error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: "Failed to reset password"
    }, 500);
  }
}

// Change password (for authenticated users)
export async function changePassword(c: Context) {
  try {
    const { currentPassword, newPassword, confirmPassword } = await c.req.json();
    const user = c.get('user');
    
    if (!user) {
      throw new HTTPException(401, { message: 'Authentication required' });
    }
    
    if (newPassword !== confirmPassword) {
      return c.json({
        success: false,
        message: "Passwords don't match"
      }, 400);
    }
    
    // Validate password against policy
    const validation = await passwordService.validatePassword(newPassword, passwordPolicy);
    if (!validation.valid) {
      return c.json({
        success: false,
        message: "Password doesn't meet requirements",
        errors: validation.errors
      }, 400);
    }
    
    // Change password
    const result = await passwordService.changePassword(user.id, currentPassword, newPassword);
    
    if (!result.success) {
      return c.json({
        success: false,
        message: result.message || "Failed to change password"
      }, 400);
    }
    
    return c.json({
      success: true,
      message: "Password changed successfully"
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    logger.error('Change password error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: "Failed to change password"
    }, 500);
  }
}
