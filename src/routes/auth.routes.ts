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
  oauthCallback,
  getWebAuthnLoginOptions,
  verifyWebAuthnLogin,
  // Import schemas from controller
  registerSchema,
  loginSchema,
  userSchema,
  authResponseSchema,
  errorResponseSchema,
  loginResponseSchema,
  refreshTokenSchema,
  refreshTokenResponseSchema,
  mfaVerificationSchema
} from '../controllers/auth.controller';

// Define common schemas for OpenAPI documentation
// All schemas moved to controller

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
            schema: registerSchema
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
            schema: loginSchema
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
            schema: refreshTokenSchema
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
    method: 'get',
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
              redirectUrl: z.string()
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
            schema: z.object({
              success: z.boolean(),
              accessToken: z.string(),
              refreshToken: z.string(),
              user: userSchema,
              isNewUser: z.boolean().optional()
            })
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

// WebAuthn login options route
router.openapi(
  createRoute({
    method: 'post',
    path: '/webauthn/login/options',
    tags: ['Authentication'],
    summary: 'Get WebAuthn login options',
    description: 'Get WebAuthn authentication options for passwordless login',
    request: {
      body: {
        content: {
          'application/json': {
            schema: z.object({
              email: z.string().email().optional()
            })
          }
        }
      }
    },
    responses: {
      200: {
        description: 'WebAuthn login options',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              options: z.any(),
              message: z.string().optional()
            })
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
  getWebAuthnLoginOptions
);

// WebAuthn login verification route
router.openapi(
  createRoute({
    method: 'post',
    path: '/webauthn/login/verify',
    tags: ['Authentication'],
    summary: 'Verify WebAuthn login',
    description: 'Verify WebAuthn authentication for passwordless login',
    request: {
      body: {
        content: {
          'application/json': {
            schema: z.object({
              authenticationResponse: z.any()
            })
          }
        }
      }
    },
    responses: {
      200: {
        description: 'WebAuthn login successful',
        content: {
          'application/json': {
            schema: z.object({
              success: z.boolean(),
              accessToken: z.string(),
              refreshToken: z.string(),
              user: userSchema
            })
          }
        }
      },
      400: {
        description: 'Invalid authentication response',
        content: {
          'application/json': {
            schema: errorResponseSchema
          }
        }
      },
      401: {
        description: 'Authentication failed',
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
  verifyWebAuthnLogin
);

export default router; 