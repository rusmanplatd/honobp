import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { authMiddleware } from '../middlewares/auth';
import {
  // Import schemas from controller
  requestResetSchema,
  resetPasswordSchema,
  verifyTokenSchema,
  changePasswordSchema,
  // Import controller functions
  requestReset,
  verifyToken,
  resetPassword,
  changePassword
} from '../controllers/password.controller';

// Create a new OpenAPIHono instance for password routes
const router = new OpenAPIHono();

// Apply authentication middleware to protected routes
router.use('/change', authMiddleware);

// Define response schemas
const responseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  errors: z.array(z.string()).optional(),
});

// Request password reset route
router.openapi(
  createRoute({
    method: 'post',
    path: '/request-reset',
    tags: ['Password'],
    summary: 'Request password reset',
    description: 'Sends a password reset email to the user',
    request: {
      body: {
        content: {
          'application/json': {
            schema: requestResetSchema,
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
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  requestReset
);

// Verify reset token route
router.openapi(
  createRoute({
    method: 'post',
    path: '/verify-token',
    tags: ['Password'],
    summary: 'Verify reset token',
    description: 'Verify if a password reset token is valid',
    request: {
      body: {
        content: {
          'application/json': {
            schema: verifyTokenSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: 'Token is valid',
        content: {
          'application/json': {
            schema: responseSchema,
          },
        },
      },
      400: {
        description: 'Invalid or expired token',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  verifyToken
);

// Reset password route
router.openapi(
  createRoute({
    method: 'post',
    path: '/reset',
    tags: ['Password'],
    summary: 'Reset password',
    description: 'Reset password using token from email',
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
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  resetPassword
);

// Change password route
router.openapi(
  createRoute({
    method: 'post',
    path: '/change',
    tags: ['Password'],
    security: [{ bearerAuth: [] }],
    summary: 'Change password',
    description: 'Change password for authenticated user',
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
            schema: errorResponseSchema,
          },
        },
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  changePassword
);

export default router; 