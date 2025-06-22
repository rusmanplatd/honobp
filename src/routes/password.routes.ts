import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { authenticate } from '../middlewares/auth';

// Create a new OpenAPIHono instance for password routes
const passwordRoutes = new OpenAPIHono();

// Apply authentication middleware to protected routes
passwordRoutes.use('/change', authenticate);

// Define schemas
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
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  errors: z.array(z.string()).optional(),
});

// Import controllers when they're implemented
// import { forgotPassword, resetPassword, changePassword } from '../controllers/password.controller';

// Define routes (commented out until controllers are fully implemented)
/*
passwordRoutes.openapi(
  createRoute({
    method: 'post',
    path: '/forgot',
    tags: ['Password'],
    summary: 'Request password reset',
    description: 'Sends a password reset email to the user',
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
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  forgotPassword
);

passwordRoutes.openapi(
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
    },
  }),
  resetPassword
);

passwordRoutes.openapi(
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
    },
  }),
  changePassword
);
*/

export default passwordRoutes; 