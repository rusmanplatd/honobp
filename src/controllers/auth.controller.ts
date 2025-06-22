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
        
        // Get user tenants
        const userTenants = await userService.getUserTenants(user.id);
        const tenantIds = userTenants.map(ut => ut.tenantId);
        const primaryTenantId = userTenants.find(ut => ut.isPrimary)?.tenantId || null;
        
        // Generate JWT token
        const token = await generateToken(user.id, user.email, {
          tenantIds,
          primaryTenantId,
          currentTenantId: tenantId
        });
        
        return c.json({
          success: true,
          data: {
            user: {
              id: user.id,
              name: user.name,
              email: user.email,
              tenantIds,
              primaryTenantId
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
      summary: 'Login with email and password',
      description: 'Authenticate a user with email and password',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: loginSchema
          }
        }
      },
      responses: {
        '200': {
          description: 'Login successful',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  data: {
                    type: 'object',
                    properties: {
                      user: {
                        type: 'object',
                        properties: {
                          id: { type: 'number' },
                          name: { type: 'string' },
                          email: { type: 'string' },
                          tenantIds: { 
                            type: 'array',
                            items: { type: 'number' }
                          },
                          primaryTenantId: { 
                            type: 'number',
                            nullable: true
                          }
                        }
                      },
                      token: { type: 'string' },
                      requiresMfa: { type: 'boolean' },
                      mfaMethods: { 
                        type: 'array',
                        items: { type: 'string' }
                      }
                    }
                  }
                }
              }
            }
          }
        },
        '401': {
          description: 'Authentication failed',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  message: { type: 'string' }
                }
              }
            }
          }
        }
      }
    }),
    async (c) => {
      try {
        const { email, password, tenantId } = c.req.valid('json');
        const clientIp = getClientIp(c);
        
        // Get tenant ID from context if not provided in request
        const contextTenantId = c.get('tenantId');
        const effectiveTenantId = tenantId || contextTenantId;
        
        // Verify credentials
        const user = await userService.verifyCredentials(email, password, effectiveTenantId);
        
        if (!user) {
          // Log failed login attempt
          await userService.recordFailedLoginAttempt(email);
          
          return c.json({
            success: false,
            message: 'Invalid email or password'
          }, 401);
        }
        
        // Check if account is locked
        if (user.lockedUntil && user.lockedUntil > new Date()) {
          const remainingTime = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 1000 / 60);
          
          return c.json({
            success: false,
            message: `Account is locked. Please try again in ${remainingTime} minute(s).`
          }, 401);
        }
        
        // Check if email verification is required
        if (env.REQUIRE_EMAIL_VERIFICATION === 'true' && !user.emailVerified) {
          return c.json({
            success: false,
            message: 'Email verification required',
            requiresEmailVerification: true
          }, 401);
        }
        
        // Reset failed login attempts
        await userService.resetFailedLoginAttempts(user.id);
        
        // Check if MFA is required
        const mfaSettings = await mfaService.getUserMfaSettings(user.id);
        const requiresMfa = mfaSettings && mfaSettings.enabled;
        
        // Get user tenants
        const userTenants = await userService.getUserTenants(user.id);
        const tenantIds = userTenants.map(ut => ut.tenantId);
        const primaryTenantId = userTenants.find(ut => ut.isPrimary)?.tenantId || null;
        
        // If a specific tenant was requested, check if user belongs to it
        if (effectiveTenantId && !tenantIds.includes(effectiveTenantId)) {
          return c.json({
            success: false,
            message: 'User does not have access to this tenant'
          }, 403);
        }
        
        // Get user roles
        const roles = await userService.getUserRoles(user.id);
        const roleNames = roles.map(role => role.name);
        
        // Get user permissions
        const permissions = await userService.getUserPermissions(user.id);
        const permissionNames = permissions.map(permission => permission.name);
        
        // Generate token with tenant information
        const token = await generateToken(user.id, user.email, {
          tenantIds,
          primaryTenantId,
          currentTenantId: effectiveTenantId || primaryTenantId,
          roles: roleNames,
          permissions: permissionNames,
        });
        
        // Record successful login
        await userService.recordSuccessfulLogin(user.id);
        
        // Check for login risk
        const loginRiskLevel = await assessLoginRisk(user.id, clientIp);
        
        // If MFA is required or login risk is high, return MFA challenge
        if (requiresMfa || loginRiskLevel === 'high') {
          // Get available MFA methods
          const mfaMethods = [];
          
          if (mfaSettings?.totpEnabled) {
            mfaMethods.push('totp');
          }
          
          if (mfaSettings?.webauthnEnabled) {
            mfaMethods.push('webauthn');
          }
          
          if (mfaSettings?.smsEnabled) {
            mfaMethods.push('sms');
          }
          
          if (mfaSettings?.emailEnabled) {
            mfaMethods.push('email');
          }
          
          // Generate temporary MFA token
          const mfaToken = await mfaService.generateMfaToken(user.id);
          
          // If login risk is high but MFA is not enabled, force email verification
          if (loginRiskLevel === 'high' && mfaMethods.length === 0) {
            // Send risk-based verification email
            await mfaService.sendRiskBasedVerificationEmail(user.id, user.email);
            
            return c.json({
              success: false,
              message: 'Suspicious login detected',
              requiresRiskVerification: true,
              mfaToken
            }, 401);
          }
          
          return c.json({
            success: false,
            message: 'MFA verification required',
            requiresMfa: true,
            mfaMethods,
            mfaToken
          }, 401);
        }
        
        // Generate refresh token if enabled
        let refreshToken = null;
        if (env.USE_REFRESH_TOKENS === 'true') {
          refreshToken = await generateRefreshToken(user.id, clientIp);
        }
        
        return c.json({
          success: true,
          data: {
            user: {
              id: user.id,
              name: user.name,
              email: user.email,
              tenantIds,
              primaryTenantId
            },
            token,
            refreshToken
          }
        });
      } catch (error) {
        logger.error('Login error', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined
        });
        
        return c.json({
          success: false,
          message: 'Authentication failed'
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