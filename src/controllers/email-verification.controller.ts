import type { Context } from 'hono';
import { z } from 'zod';
import { EmailVerificationService } from '../services/email-verification.service';
import { logger } from '../utils/observability';
import { env } from '../config/env';

const emailVerificationService = new EmailVerificationService();

// Schema definitions
export const verifyEmailSchema = z.object({
  token: z.string(),
});

export const resendVerificationSchema = z.object({
  email: z.string().email().optional(),
});

export const responseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

export const verificationStatusSchema = z.object({
  verified: z.boolean(),
});

/**
 * Verify email with token
 */
export async function verifyEmail(c: Context) {
  try {
    const { token } = await c.req.json<{ token: string }>();
    
    if (!token) {
      return c.json({
        success: false,
        message: 'Verification token is required',
      }, 400);
    }
    
    const success = await emailVerificationService.verifyEmail(token);
    
    if (!success) {
      return c.json({
        success: false,
        message: 'Invalid or expired verification token',
      }, 400);
    }
    
    return c.json({
      success: true,
      message: 'Email verified successfully',
    });
  } catch (error) {
    logger.error('Error verifying email', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: 'An error occurred while verifying your email',
    }, 500);
  }
}

/**
 * Resend verification email to current user
 */
export async function resendVerificationEmail(c: Context) {
  try {
    const user = c.get('user');
    
    // Check if email is already verified
    const isVerified = await emailVerificationService.isEmailVerified(user.id);
    
    if (isVerified) {
      return c.json({
        success: false,
        message: 'Email is already verified',
      }, 400);
    }
    
    // Generate verification URL
    const verificationUrl = `${env.APP_URL}/verify-email`;
    
    // Resend verification email
    const success = await emailVerificationService.resendVerificationEmail(user.id, verificationUrl);
    
    if (!success) {
      return c.json({
        success: false,
        message: 'Failed to send verification email',
      }, 500);
    }
    
    return c.json({
      success: true,
      message: 'Verification email sent',
    });
  } catch (error) {
    logger.error('Error resending verification email', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: 'An error occurred while sending verification email',
    }, 500);
  }
}

/**
 * Check if current user's email is verified
 */
export async function checkEmailVerificationStatus(c: Context) {
  try {
    const user = c.get('user');
    
    const verified = await emailVerificationService.isEmailVerified(user.id);
    
    return c.json({
      verified,
    });
  } catch (error) {
    logger.error('Error checking verification status', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      verified: false,
    });
  }
} 