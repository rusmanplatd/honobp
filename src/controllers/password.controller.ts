import { Context } from 'hono';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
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
const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

const resetPasswordSchema = z.object({
  token: z.string(),
  password: z.string(),
  confirmPassword: z.string(),
}).refine(data => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

const changePasswordSchema = z.object({
  currentPassword: z.string(),
  newPassword: z.string(),
  confirmPassword: z.string(),
}).refine(data => data.newPassword === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

const responseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  errors: z.array(z.string()).optional(),
});

// Create password routes
export const passwordRoutes = new OpenAPIHono()
  // Forgot password route
  .openapi(
    createRoute({
      method: 'post',
      path: '/forgot',
      tags: ['Password'],
      summary: 'Request password reset',
      description: 'Send a password reset link to the user\'s email',
      request: {
        body: {
          content: {
            'application/json': {
              schema: forgotPasswordSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Password reset email sent',
          content: {
            'application/json': {
              schema: responseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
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
        const { email } = await c.req.json();
        
        // Validate email
        if (!email || !z.string().email().safeParse(email).success) {
          return c.json({
            success: false,
            message: 'Invalid email address',
          }, 400);
        }
        
        // Generate reset URL
        const resetUrl = `${env.APP_URL}/reset-password`;
        
        // Send reset email
        const result = await passwordService.sendPasswordResetEmail(email, resetUrl);
        
        // Always return success to prevent user enumeration
        return c.json({
          success: true,
          message: 'If your email is registered, you will receive password reset instructions',
        });
      } catch (error) {
        logger.error('Error in forgot password', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        return c.json({
          success: false,
          message: 'An error occurred while processing your request',
        }, 500);
      }
    }
  )
  
  // Reset password route
  .openapi(
    createRoute({
      method: 'post',
      path: '/reset',
      tags: ['Password'],
      summary: 'Reset password',
      description: 'Reset password using a token',
      request: {
        body: {
          content: {
            'application/json': {
              schema: resetPasswordSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Password reset successful',
          content: {
            'application/json': {
              schema: responseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input or token',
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
        const { token, password, confirmPassword } = await c.req.json();
        
        // Validate input
        if (!token || !password || password !== confirmPassword) {
          return c.json({
            success: false,
            message: 'Invalid input',
            errors: !password ? ['Password is required'] : 
                   password !== confirmPassword ? ['Passwords do not match'] : 
                   ['Token is required'],
          }, 400);
        }
        
        // Validate password against policy
        const validation = await passwordService.validatePassword(password);
        if (!validation.valid) {
          return c.json({
            success: false,
            message: 'Password does not meet requirements',
            errors: validation.errors,
          }, 400);
        }
        
        // Reset password
        const success = await passwordService.resetPasswordWithToken(token, password);
        
        if (!success) {
          return c.json({
            success: false,
            message: 'Invalid or expired token',
          }, 400);
        }
        
        return c.json({
          success: true,
          message: 'Password has been reset successfully',
        });
      } catch (error) {
        logger.error('Error in reset password', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        return c.json({
          success: false,
          message: 'An error occurred while processing your request',
        }, 500);
      }
    }
  )
  
  // Change password route (authenticated)
  .openapi(
    createRoute({
      method: 'post',
      path: '/change',
      tags: ['Password'],
      summary: 'Change password',
      description: 'Change password for authenticated user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: changePasswordSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Password changed successfully',
          content: {
            'application/json': {
              schema: responseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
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
        const { currentPassword, newPassword, confirmPassword } = await c.req.json();
        
        // Validate input
        if (!currentPassword || !newPassword || newPassword !== confirmPassword) {
          return c.json({
            success: false,
            message: 'Invalid input',
            errors: !currentPassword ? ['Current password is required'] : 
                   !newPassword ? ['New password is required'] : 
                   ['Passwords do not match'],
          }, 400);
        }
        
        // Change password
        const result = await passwordService.changePassword(user.id, currentPassword, newPassword);
        
        if (!result.success) {
          return c.json({
            success: false,
            message: result.message || 'Failed to change password',
          }, 400);
        }
        
        return c.json({
          success: true,
          message: 'Password changed successfully',
        });
      } catch (error) {
        logger.error('Error in change password', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        return c.json({
          success: false,
          message: 'An error occurred while processing your request',
        }, 500);
      }
    }
  )
  
  // Check password policy
  .openapi(
    createRoute({
      method: 'get',
      path: '/policy',
      tags: ['Password'],
      summary: 'Get password policy',
      description: 'Get the current password policy requirements',
      responses: {
        200: {
          description: 'Password policy',
          content: {
            'application/json': {
              schema: z.object({
                minLength: z.number(),
                requireUppercase: z.boolean(),
                requireLowercase: z.boolean(),
                requireNumbers: z.boolean(),
                requireSpecialChars: z.boolean(),
                maxAge: z.number(),
              }),
            },
          },
        },
      },
    }),
    (c) => {
      return c.json({
        minLength: parseInt(env.PASSWORD_MIN_LENGTH),
        requireUppercase: env.PASSWORD_REQUIRE_UPPERCASE === 'true',
        requireLowercase: env.PASSWORD_REQUIRE_LOWERCASE === 'true',
        requireNumbers: env.PASSWORD_REQUIRE_NUMBERS === 'true',
        requireSpecialChars: env.PASSWORD_REQUIRE_SPECIAL === 'true',
        maxAge: parseInt(env.PASSWORD_MAX_AGE),
      });
    }
  ); 