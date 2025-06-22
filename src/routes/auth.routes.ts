import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { tenantMiddleware } from '../middlewares/tenant';
import { z } from 'zod';
import {
  register,
  login,
  refreshToken,
  logout,
  verifyMFA,
  oauthLogin,
  oauthCallback
} from '../controllers/auth.controller';

// Define common schemas for OpenAPI documentation
const userSchema = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string().email(),
});

const authResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    user: userSchema,
    token: z.string(),
  }).optional(),
  accessToken: z.string().optional(),
  user: userSchema.optional(),
  message: z.string().optional(),
});

const loginResponseSchema = z.object({
  success: z.boolean(),
  accessToken: z.string().optional(),
  user: userSchema.optional(),
  message: z.string().optional(),
});

const refreshTokenResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    token: z.string(),
    refreshToken: z.string(),
    expiresAt: z.string(),
  }).optional(),
  message: z.string().optional(),
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

const loginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  rememberDevice: z.boolean().optional(),
});

const registerRequestSchema = z.object({
  name: z.string().min(3).max(255),
  email: z.string().email(),
  password: z.string().min(6),
});

const refreshTokenRequestSchema = z.object({
  refreshToken: z.string(),
});

const mfaVerificationSchema = z.object({
  type: z.string(),
  code: z.string(),
  sessionToken: z.string(),
});

const router = new OpenAPIHono();

// Apply tenant middleware to all routes
router.use('/*', tenantMiddleware);

// Register route
router.openapi(
  createRoute({
    method: 'post',
    path: '/register',
    tags: ['Authentication'],
    summary: 'Register a new user',
    description: 'Create a new user account',
    request: {
      body: {
        content: {
          'application/json': {
            schema: registerRequestSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'User registered successfully',
        content: {
          'application/json': {
            schema: authResponseSchema
          }
        }
      },
      400: {
        description: 'Invalid input or user already exists',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  register
);

// Login route
router.openapi(
  createRoute({
    method: 'post',
    path: '/login',
    tags: ['Authentication'],
    summary: 'Login',
    description: 'Authenticate user and get access token',
    request: {
      body: {
        content: {
          'application/json': {
            schema: loginRequestSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'Login successful',
        content: {
          'application/json': {
            schema: loginResponseSchema
          }
        }
      },
      401: {
        description: 'Invalid credentials',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  login
);

// Refresh token route
router.openapi(
  createRoute({
    method: 'post',
    path: '/refresh-token',
    tags: ['Authentication'],
    summary: 'Refresh access token',
    description: 'Get a new access token using a refresh token',
    request: {
      body: {
        content: {
          'application/json': {
            schema: refreshTokenRequestSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'Token refreshed successfully',
        content: {
          'application/json': {
            schema: refreshTokenResponseSchema
          }
        }
      },
      400: {
        description: 'Invalid refresh token',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  refreshToken
);

// Logout route
router.openapi(
  createRoute({
    method: 'post',
    path: '/logout',
    tags: ['Authentication'],
    summary: 'Logout',
    description: 'Invalidate the current access token',
    responses: {
      200: {
        description: 'Logout successful',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      401: {
        description: 'Unauthorized',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    },
    security: [{ bearerAuth: [] }]
  }),
  logout
);

// Verify MFA route
router.openapi(
  createRoute({
    method: 'post',
    path: '/verify-mfa',
    tags: ['Authentication'],
    summary: 'Verify MFA code',
    description: 'Verify multi-factor authentication code',
    request: {
      body: {
        content: {
          'application/json': {
            schema: mfaVerificationSchema
          }
        }
      }
    },
    responses: {
      200: {
        description: 'MFA verification successful',
        content: {
          'application/json': {
            schema: authResponseSchema
          }
        }
      },
      400: {
        description: 'Invalid MFA code',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  verifyMFA
);

// OAuth login route
router.openapi(
  createRoute({
    method: 'post',
    path: '/oauth/:provider',
    tags: ['Authentication'],
    summary: 'OAuth login',
    description: 'Initiate OAuth login flow',
    request: {
      params: z.object({
        provider: z.string().describe('OAuth provider (e.g., google, facebook, github)')
      })
    },
    responses: {
      200: {
        description: 'OAuth login initiated',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              url: z.string()
            })
          }
        }
      },
      400: {
        description: 'Invalid provider',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  oauthLogin
);

// OAuth callback route
router.openapi(
  createRoute({
    method: 'get',
    path: '/oauth/:provider/callback',
    tags: ['Authentication'],
    summary: 'OAuth callback',
    description: 'Handle OAuth callback',
    request: {
      params: z.object({
        provider: z.string().describe('OAuth provider (e.g., google, facebook, github)')
      }),
      query: z.object({
        code: z.string().optional(),
        state: z.string().optional(),
        error: z.string().optional()
      })
    },
    responses: {
      200: {
        description: 'OAuth login successful',
        content: {
          'application/json': {
            schema: authResponseSchema
          }
        }
      },
      400: {
        description: 'Invalid OAuth callback',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      500: {
        description: 'Server error',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      }
    }
  }),
  oauthCallback
);

export default router; 