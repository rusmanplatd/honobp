import type { Context } from 'hono';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { EmailVerificationService } from '../services/email-verification.service';
import { authenticate } from '../middlewares/auth';
import { logger } from '../utils/observability';
import { env } from '../config/env';

const emailVerificationService = new EmailVerificationService();

// Schema definitions
const verifyEmailSchema = z.object({
  token: z.string(),
});

const resendVerificationSchema = z.object({
  email: z.string().email().optional(),
});

const responseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Create email verification routes
export const emailVerificationRoutes = new OpenAPIHono()
  // Verify email route
  .openapi(
    createRoute({
      method: 'post',
      path: '/verify',
      tags: ['Email Verification'],
      summary: 'Verify email address',
      description: 'Verify email address with token',
      request: {
        body: {
          content: {
            'application/json': {
              schema: verifyEmailSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Email verified successfully',
          content: {
            'application/json': {
              schema: responseSchema,
            },
          },
        },
        400: {
          description: 'Invalid token',
          content: {
            'application/json': {
              schema: responseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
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
  )
  
  // Resend verification email route (authenticated)
  .openapi(
    createRoute({
      method: 'post',
      path: '/resend',
      tags: ['Email Verification'],
      summary: 'Resend verification email',
      description: 'Resend verification email to current user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Verification email sent',
          content: {
            'application/json': {
              schema: responseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: responseSchema,
            },
          },
        },
      },
    }),
    authenticate,
    async (c) => {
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
  )
  
  // Check verification status (authenticated)
  .openapi(
    createRoute({
      method: 'get',
      path: '/status',
      tags: ['Email Verification'],
      summary: 'Check email verification status',
      description: 'Check if current user\'s email is verified',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Email verification status',
          content: {
            'application/json': {
              schema: z.object({
                verified: z.boolean(),
              }),
            },
          },
        },
        401: {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: responseSchema,
            },
          },
        },
      },
    }),
    authenticate,
    async (c) => {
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
  ); 