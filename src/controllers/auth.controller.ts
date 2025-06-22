import type { Context } from 'hono';
import { UserService } from '../services/user.service';
import { SSOService } from '../services/sso.service';
import { generateToken, generateRefreshToken, verifyRefreshToken, rotateRefreshToken, revokeRefreshToken, blacklistToken } from '../utils/jwt';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { MFAService, MFAMethod } from '../services/mfa.service';
import { WebAuthnService } from '../services/webauthn.service';
import * as jose from 'jose';
import { env } from '../config/env';
import { logger } from '../utils/observability';
import { getClientIp } from '../utils/requestUtils';
import { PasswordService } from '../services/password.service';
import { EmailVerificationService } from '../services/email-verification.service';

const userService = new UserService();
const ssoService = new SSOService();
const mfaService = new MFAService();
const webauthnService = new WebAuthnService();
const passwordService = new PasswordService();
const emailVerificationService = new EmailVerificationService();

// Validation schemas
const registerSchema = z.object({
  name: z.string().min(3).max(255),
  email: z.string().email(),
  password: z.string().min(6),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  rememberDevice: z.boolean().optional().default(false),
});

// OpenAPI schemas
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
  }),
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Add login response schema
const loginResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
  accessToken: z.string().optional(),
  refreshToken: z.string().optional(),
  user: userSchema.optional(),
  rememberDeviceToken: z.string().nullable().optional(),
  requireMFA: z.boolean().optional(),
  mfaMethods: z.array(z.string()).optional(),
  mfaToken: z.string().optional(),
  riskFactors: z.record(z.any()).optional(),
});

// Add MFA verification schema
const mfaVerificationSchema = z.object({
  type: z.enum([MFAMethod.TOTP, MFAMethod.SMS, MFAMethod.BACKUP, MFAMethod.EMAIL, MFAMethod.WEBAUTHN]),
  code: z.string(),
  sessionToken: z.string(),
});

// Add MFA session response schema
const mfaSessionResponseSchema = z.object({
  success: z.boolean(),
  requiresMFA: z.boolean(),
  sessionToken: z.string().optional(),
  methods: z.array(z.string()).optional(),
  message: z.string().optional(),
});

// Add refresh token schema
const refreshTokenSchema = z.object({
  refreshToken: z.string(),
});

// Add refresh token response schema
const refreshTokenResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    token: z.string(),
    refreshToken: z.string(),
    expiresAt: z.string(),
  }),
});

// Routes
export const authRoutes = new OpenAPIHono()
  // Register a new user
  .openapi(
    createRoute({
      method: 'post',
      path: '/register',
      tags: ['Authentication'],
      summary: 'Register a new user',
      description: 'Register a new user for the current tenant',
      request: {
        body: {
          content: {
            'application/json': {
              schema: registerSchema,
            },
          },
        },
      },
      responses: {
        201: {
          description: 'User registered successfully',
          content: {
            'application/json': {
              schema: authResponseSchema,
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
    zValidator('json', registerSchema),
    async (c) => {
      try {
        const { name, email, password } = c.req.valid('json');
        
        // Get tenant ID from context
        const tenantId = c.get('tenantId');
        
        // Check if user already exists
        const existingUser = await userService.getUserByEmail(email, tenantId);
        if (existingUser) {
          return c.json({ success: false, message: 'User already exists' }, 400);
        }
        
        // Validate password against policy
        const validation = passwordService.validatePassword(password);
        if (!validation.valid) {
          return c.json({
            success: false,
            message: 'Password does not meet requirements',
            errors: validation.errors,
          }, 400);
        }
        
        // Create user
        const user = await userService.createUser({
          name,
          email,
          password,
          tenantId,
          emailVerified: !env.REQUIRE_EMAIL_VERIFICATION || env.REQUIRE_EMAIL_VERIFICATION !== 'true',
          passwordChangedAt: new Date(),
        });
        
        // If email verification is required, send verification email
        if (env.REQUIRE_EMAIL_VERIFICATION === 'true') {
          // Generate verification URL
          const verificationUrl = `${env.APP_URL}/verify-email`;
          
          // Send verification email
          await emailVerificationService.sendVerificationEmail(user.id, verificationUrl);
        }
        
        // Generate JWT token
        const token = await generateToken(user.id, user.email);
        
        return c.json({
          success: true,
          data: {
            user: {
              id: user.id,
              name: user.name,
              email: user.email,
            },
            token,
            requiresEmailVerification: env.REQUIRE_EMAIL_VERIFICATION === 'true',
          },
        }, 201);
      } catch (error) {
        logger.error('Registration error', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        return c.json({
          success: false,
          message: "Registration failed"
        }, 500);
      }
    }
  )
  
  // Login
  .openapi(
    createRoute({
      method: 'post',
      path: '/login',
      tags: ['Authentication'],
      summary: 'User login',
      description: 'Authenticate a user with email and password',
      request: {
        body: {
          content: {
            'application/json': {
              schema: loginSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Login successful',
          content: {
            'application/json': {
              schema: loginResponseSchema,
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
          description: 'Authentication failed',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        const { email, password, rememberDevice } = await c.req.json();
        
        // Get client IP and user agent for risk assessment
        const ipAddress = getClientIp(c);
        const userAgent = c.req.header('User-Agent') || '';
        
        // Attempt to authenticate user
        const result = await authService.login(email, password, ipAddress);
        
        if (!result.success) {
          return c.json({
            success: false,
            message: result.message || 'Authentication failed',
          }, 401);
        }
        
        const { user, accessToken, refreshToken } = result;
        
        // Check if MFA is required
        const isMfaEnabled = await mfaService.isMFAEnabled(user.id);
        
        // If MFA is enabled, check if we need to verify
        if (isMfaEnabled) {
          // Check for remember device token
          const rememberToken = c.req.header('X-Remember-Device');
          if (rememberToken) {
            const isValidToken = await mfaService.verifyRememberDeviceToken(user.id, rememberToken);
            if (isValidToken) {
              // Skip MFA if device is remembered
              logger.info('MFA skipped due to remembered device', { userId: user.id });
            } else {
              // Check if MFA is required based on risk assessment
              const mfaRequired = await mfaService.isMFARequired(user.id, ipAddress, userAgent);
              
              if (mfaRequired.required) {
                // Get available MFA methods
                const methods = await mfaService.getAvailableMethods(user.id);
                
                // Return partial authentication response
                return c.json({
                  success: true,
                  requireMFA: true,
                  mfaMethods: methods,
                  mfaToken: accessToken,
                  riskFactors: mfaRequired.riskBased ? mfaRequired.factors : undefined,
                });
              }
            }
          } else {
            // Check if MFA is required based on risk assessment
            const mfaRequired = await mfaService.isMFARequired(user.id, ipAddress, userAgent);
            
            if (mfaRequired.required) {
              // Get available MFA methods
              const methods = await mfaService.getAvailableMethods(user.id);
              
              // Return partial authentication response
              return c.json({
                success: true,
                requireMFA: true,
                mfaMethods: methods,
                mfaToken: accessToken,
                riskFactors: mfaRequired.riskBased ? mfaRequired.factors : undefined,
              });
            }
          }
        }
        
        // Generate remember device token if requested
        let deviceToken = null;
        if (rememberDevice && isMfaEnabled) {
          deviceToken = await mfaService.generateRememberDeviceToken(user.id);
        }
        
        // Record successful login
        await recordLoginAttempt(user.id, true, ipAddress, userAgent);
        
        // Set cookies if enabled
        if (env.USE_COOKIES === 'true') {
          setCookies(c, accessToken, refreshToken);
        }
        
        // Return full authentication response
        return c.json({
          success: true,
          message: 'Authentication successful',
          accessToken,
          refreshToken,
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
          },
          rememberDeviceToken: deviceToken,
        });
      } catch (error) {
        logger.error('Login error', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        return c.json({
          success: false,
          message: 'An error occurred during authentication',
        }, 500);
      }
    }
  )
  
  // SSO Login/Register
  .openapi(
    createRoute({
      method: 'post',
      path: '/sso/{provider}',
      tags: ['Authentication'],
      summary: 'SSO Login/Register',
      description: 'Login or register with an SSO provider',
      request: {
        params: z.object({
          provider: z.string(),
        }),
        body: {
          content: {
            'application/json': {
              schema: z.object({
                externalId: z.string(),
                email: z.string().email(),
                name: z.string(),
                profileData: z.record(z.any()).optional(),
              }),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'SSO login successful',
          content: {
            'application/json': {
              schema: authResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input or provider not configured',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      const provider = c.req.param('provider');
      const body = await c.req.json();
      
      // Get tenant ID from context
      const tenantId = c.get('tenantId');
      if (!tenantId) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      // Check if provider is valid
      const providerConfig = await ssoService.getProviderByName(tenantId, provider);
      if (!providerConfig) {
        return c.json({ 
          success: false, 
          message: `SSO provider ${provider} is not configured for this tenant` 
        }, 400);
      }
      
      try {
        const result = await ssoService.handleSSOAuth(
          tenantId,
          provider,
          body.externalId,
          body.email,
          body.name,
          body.profileData || {}
        );
        
        return c.json({
          success: true,
          data: {
            user: {
              id: result.user.id,
              name: result.user.name,
              email: result.user.email,
            },
            token: result.token,
          },
        });
      } catch (error) {
        logger.error('SSO authentication error', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          provider,
          email: body.email
        });
        return c.json({ success: false, message: 'Authentication failed' }, 500);
      }
    }
  )

  // Add MFA verification route
  .openapi(
    createRoute({
      method: 'post',
      path: '/mfa/verify',
      tags: ['Authentication'],
      summary: 'Verify MFA',
      description: 'Verify MFA code during login',
      request: {
        body: {
          content: {
            'application/json': {
              schema: mfaVerificationSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'MFA verification successful',
          content: {
            'application/json': {
              schema: authResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const data = await c.req.json();
        
        // Validate request
        const validation = mfaVerificationSchema.safeParse(data);
        if (!validation.success) {
          return c.json({
            success: false,
            message: 'Invalid input',
          }, 400);
        }
        
        const { type, code, sessionToken } = validation.data;
        
        // Verify session token
        const payload = await verifyMFASessionToken(sessionToken);
        if (!payload || !payload.userId) {
          return c.json({
            success: false,
            message: 'Invalid or expired session',
          }, 401);
        }
        
        const userId = payload.userId;
        
        // Get user
        const user = await userService.getUserById(userId);
        if (!user) {
          return c.json({
            success: false,
            message: 'User not found',
          }, 401);
        }
        
        // Verify MFA code
        let verificationResult;
        
        switch (type) {
          case MFAMethod.TOTP:
            verificationResult = await mfaService.verifyTOTP(userId, code);
            break;
          case MFAMethod.SMS:
            verificationResult = await mfaService.verifyCode(userId, code, MFAMethod.SMS);
            break;
          case MFAMethod.BACKUP:
            verificationResult = await mfaService.verifyBackupCode(userId, code);
            break;
          case MFAMethod.EMAIL:
            verificationResult = await mfaService.verifyCode(userId, code, MFAMethod.EMAIL);
            break;
          default:
            return c.json({
              success: false,
              message: 'Unsupported MFA type',
            }, 400);
        }
        
        if (!verificationResult.success) {
          return c.json({
            success: false,
            message: verificationResult.message,
          }, 401);
        }
        
        // Generate JWT token
        const token = await generateToken(user);
        
        return c.json({
          success: true,
          token,
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            tenantId: user.tenantId,
          },
        });
      } catch (error) {
        logger.error('MFA verification error', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined
        });
        return c.json({
          success: false,
          message: 'MFA verification failed',
        }, 500);
      }
    }
  )

  // Add refresh token route
  .openapi(
    createRoute({
      method: 'post',
      path: '/refresh',
      tags: ['Authentication'],
      summary: 'Refresh access token',
      description: 'Get a new access token using a refresh token',
      request: {
        body: {
          content: {
            'application/json': {
              schema: refreshTokenSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Token refreshed successfully',
          content: {
            'application/json': {
              schema: refreshTokenResponseSchema,
            },
          },
        },
        401: {
          description: 'Invalid refresh token',
          content: {
            'application/json': {
              schema: errorResponseSchema,
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        // Get refresh token from request body or cookie
        let refreshToken = c.req.valid('json')?.refreshToken;
        
        if (!refreshToken) {
          // Try to get from cookie
          refreshToken = c.req.cookie('refreshToken');
        }
        
        if (!refreshToken) {
          return c.json({
            success: false,
            message: 'Refresh token is required',
          }, 401);
        }
        
        const clientIp = getClientIp(c);
        
        // Verify refresh token
        const tokenData = await verifyRefreshToken(refreshToken, clientIp);
        
        if (!tokenData) {
          return c.json({
            success: false,
            message: 'Invalid refresh token',
          }, 401);
        }
        
        // Get user
        const user = await userService.getUserById(tokenData.userId);
        
        if (!user) {
          return c.json({
            success: false,
            message: 'User not found',
          }, 401);
        }
        
        // Get user roles
        const roles = await userService.getUserRoles(user.id);
        const roleNames = roles.map(role => role.name);
        
        // Get user permissions
        const permissions = await userService.getUserPermissions(user.id);
        const permissionNames = permissions.map(permission => permission.name);
        
        // Generate new access token
        const token = await generateToken(user.id, user.email, {
          tenantId: user.tenantId,
          roles: roleNames,
          permissions: permissionNames,
        });
        
        // Rotate refresh token (reuse rememberMe setting from token family)
        const newRefreshTokenData = await rotateRefreshToken(refreshToken, user.id, clientIp);
        
        if (!newRefreshTokenData) {
          return c.json({
            success: false,
            message: 'Failed to rotate refresh token',
          }, 500);
        }
        
        // Set new refresh token in HTTP-only cookie
        c.cookie('refreshToken', newRefreshTokenData.token, {
          httpOnly: true,
          secure: env.NODE_ENV === 'production',
          sameSite: 'strict',
          path: '/api/auth/refresh',
          maxAge: 7 * 24 * 60 * 60, // 7 days
          domain: env.COOKIE_DOMAIN,
        });
        
        return c.json({
          success: true,
          data: {
            token,
            refreshToken: newRefreshTokenData.token,
            expiresAt: newRefreshTokenData.expiresAt.toISOString(),
          },
        });
      } catch (error) {
        logger.error('Error refreshing token', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        return c.json({
          success: false,
          message: 'Failed to refresh token',
        }, 500);
      }
    }
  )

  // Add logout route
  .openapi(
    createRoute({
      method: 'post',
      path: '/logout',
      tags: ['Authentication'],
      summary: 'Logout user',
      description: 'Logout user and invalidate tokens',
      request: {
        body: {
          content: {
            'application/json': {
              schema: z.object({
                refreshToken: z.string().optional(),
                allDevices: z.boolean().optional().default(false),
              }),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Logged out successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
      },
    }),
    async (c) => {
      try {
        // Get current token
        const authHeader = c.req.header('authorization');
        let currentToken = null;
        
        if (authHeader && authHeader.startsWith('Bearer ')) {
          currentToken = authHeader.slice(7);
        }
        
        // Get refresh token from request body or cookie
        const body = await c.req.json();
        let refreshToken = body.refreshToken;
        
        if (!refreshToken) {
          // Try to get from cookie
          refreshToken = c.req.cookie('refreshToken');
        }
        
        const clientIp = getClientIp(c);
        
        // Blacklist current token if available
        if (currentToken) {
          await blacklistToken(currentToken);
        }
        
        // Revoke refresh token if available
        if (refreshToken) {
          if (body.allDevices) {
            // Get user ID from token
            const tokenData = await verifyRefreshToken(refreshToken, clientIp);
            
            if (tokenData) {
              // Revoke all refresh tokens for this user
              await revokeAllUserRefreshTokens(tokenData.userId, clientIp, 'User logged out from all devices');
            }
          } else {
            // Revoke just this refresh token
            await revokeRefreshToken(refreshToken, clientIp, 'User logged out');
          }
        }
        
        // Clear refresh token cookie
        c.cookie('refreshToken', '', {
          httpOnly: true,
          secure: env.NODE_ENV === 'production',
          sameSite: 'strict',
          path: '/api/auth/refresh',
          maxAge: 0,
          domain: env.COOKIE_DOMAIN,
        });
        
        return c.json({
          success: true,
          message: 'Logged out successfully',
        });
      } catch (error) {
        logger.error('Error logging out', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        return c.json({
          success: true, // Still return success to client
          message: 'Logged out successfully',
        });
      }
    }
  );

// Helper functions for MFA session tokens
async function generateMFASessionToken(user: any) {
  const payload = {
    userId: user.id,
    email: user.email,
    tenantId: user.tenantId,
    type: 'mfa_session',
    exp: Math.floor(Date.now() / 1000) + 5 * 60, // 5 minutes
  };
  
  const secret = new TextEncoder().encode(env.JWT_SECRET);
  return await new jose.SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .sign(secret);
}

async function verifyMFASessionToken(token: string) {
  try {
    const secret = new TextEncoder().encode(env.JWT_SECRET);
    const { payload } = await jose.jwtVerify(token, secret);
    
    if (payload.type !== 'mfa_session') {
      return null;
    }
    
    return payload;
  } catch (error) {
    logger.error('MFA session token verification error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    return null;
  }
} 