import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { authMiddleware } from '../middlewares/auth';
import { verifyEmail, resendVerificationEmail, checkEmailVerificationStatus } from '../controllers/email-verification.controller';
import { verifyEmailSchema, responseSchema, verificationStatusSchema } from '../schemas/email-verification.schema';

// Create router
const router = new OpenAPIHono();

// Verify email route
router.openapi(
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
  verifyEmail
);

// Add authentication middleware for protected routes
const authenticatedRouter = new OpenAPIHono();
authenticatedRouter.use('*', authMiddleware);

// Resend verification email route (authenticated)
authenticatedRouter.openapi(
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
  resendVerificationEmail
);

// Check verification status (authenticated)
authenticatedRouter.openapi(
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
            schema: verificationStatusSchema,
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
  checkEmailVerificationStatus
);

// Mount authenticated routes
router.route('/resend', authenticatedRouter);
router.route('/status', authenticatedRouter);

export default router; 