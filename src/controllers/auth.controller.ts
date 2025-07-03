import type { Context } from 'hono';
import { UserService } from '../services/user.service';
import * as ssoService from '../services/sso.service';
import { generateToken, generateRefreshToken, verifyRefreshToken, rotateRefreshToken, revokeRefreshToken, blacklistToken } from '../utils/jwt';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import * as mfaService from '../services/mfa.service';
import { MFAMethod } from '../services/mfa.service';
import * as webauthnService from '../services/webauthn.service';
import * as jose from 'jose';
import { env } from '../config/env';
import { logger } from '../utils/observability';
import { getClientIp } from '../utils/requestUtils';
import * as passwordService from '../services/password.service';
import * as emailVerificationService from '../services/email-verification.service';
import { HTTPException } from 'hono/http-exception';
import { nanoid } from 'nanoid';
import { UserSchema, ErrorSchema } from '../utils/openapi';
import { sessionManager } from '../utils/auth';

const userService = new UserService();

// Validation schemas
export const registerSchema = z.object({
  name: z.string().min(3).max(255),
  email: z.string().email(),
  password: z.string().min(6),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  rememberDevice: z.boolean().optional().default(false),
});

// OpenAPI schemas
export const userSchema = UserSchema.pick({
  id: true,
  name: true,
  email: true,
});

export const authResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    user: userSchema,
    token: z.string(),
  }).optional(),
  accessToken: z.string().optional(),
  user: userSchema.optional(),
  message: z.string().optional(),
});

export const errorResponseSchema = ErrorSchema;

// Add login response schema
export const loginResponseSchema = z.object({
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
export const mfaVerificationSchema = z.object({
  type: z.enum([MFAMethod.TOTP, MFAMethod.SMS, MFAMethod.BACKUP, MFAMethod.EMAIL, MFAMethod.WEBAUTHN]),
  code: z.string(),
  sessionToken: z.string(),
});

// Add MFA session response schema
export const mfaSessionResponseSchema = z.object({
  success: z.boolean(),
  requiresMFA: z.boolean(),
  sessionToken: z.string().optional(),
  methods: z.array(z.string()).optional(),
  message: z.string().optional(),
});

// Add refresh token schema
export const refreshTokenSchema = z.object({
  refreshToken: z.string(),
});

// Add refresh token response schema
export const refreshTokenResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    token: z.string(),
    refreshToken: z.string(),
    expiresAt: z.string(),
  }),
});

// Controller functions

// Register a new user
export async function register(c: Context) {
  try {
    const { name, email, password } = await c.req.json();
    
    // Get tenant ID from context
    const tenantId = c.get('tenantId');
    
    // Check if user already exists
    const existingUser = await userService.getUserByEmail(email, tenantId);
    if (existingUser) {
      return c.json({ success: false, message: 'User already exists' }, 400);
    }
    
    // Validate password against policy
    const validation = await passwordService.validatePassword(password);
    if (!validation.valid) {
      return c.json({
        success: false,
        message: "Password doesn't meet requirements",
        errors: validation.errors
      }, 400);
    }
    
    // Create user
    const user = await userService.createUser({
      name,
      email,
      password,
      tenantId,
      emailVerified: env.REQUIRE_EMAIL_VERIFICATION !== 'true',
      passwordChangedAt: new Date(),
    });
    
    // Send verification email if required
    if (env.REQUIRE_EMAIL_VERIFICATION === 'true') {
      const verificationUrl = `${new URL(c.req.url).origin}/verify-email`;
      await emailVerificationService.resendVerificationEmail(user.id, verificationUrl);
    }
    
    // Generate JWT token
    const token = await generateToken(user.id, user.email, {
      tenantIds: [tenantId],
      primaryTenantId: tenantId,
      tenantId
    });
    
    // Generate refresh token
    const clientIp = getClientIp(c);
    const refreshTokenResult = await generateRefreshToken(user.id, clientIp);
    
    return c.json({
      success: true,
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email
        },
        token,
        refreshToken: refreshTokenResult.token,
        requireEmailVerification: env.REQUIRE_EMAIL_VERIFICATION === 'true'
      },
    });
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

// Login with email and password
export async function login(c: Context) {
  try {
    const { email, password, rememberDevice } = await c.req.json();
    
    // Get tenant ID from context
    const tenantId = c.get('tenantId');
    
    // Get client IP and user agent for security checks
    const clientIp = getClientIp(c);
    const userAgent = c.req.header('User-Agent') || 'unknown';
    
    // Check if account is locked due to too many failed attempts
    const user = await userService.getUserByEmail(email, tenantId);
    
    if (!user) {
      // Record failed attempt for non-existent user (to prevent timing attacks)
      await passwordService.recordFailedLoginAttempt(email, clientIp);
      
      return c.json({ 
        success: false, 
        message: 'Invalid credentials' 
      }, 401);
    }
    
    // Check if account is locked
    const isLocked = await passwordService.isAccountLocked(user.id);
    if (isLocked) {
      return c.json({
        success: false,
        message: 'Account is temporarily locked due to too many failed login attempts. Please try again later.'
      }, 401);
    }
    
    // Verify credentials
    const isValidCredentials = await userService.verifyCredentials(email, password, tenantId);
    
    if (!isValidCredentials) {
      // Record failed attempt
      const result = await passwordService.recordFailedLoginAttempt(email, clientIp);
      
      const message = result.locked
        ? 'Account is temporarily locked due to too many failed login attempts. Please try again later.'
        : 'Invalid credentials';
      
      return c.json({ 
        success: false, 
        message,
        attemptsLeft: result.attemptsLeft
      }, 401);
    }
    
    // Reset failed login attempts
    await passwordService.resetFailedLoginAttempts(user.id);
    
    // Check if email verification is required
    const isEmailVerified = await emailVerificationService.isEmailVerified(user.id);
    if (!isEmailVerified && env.REQUIRE_EMAIL_VERIFICATION === 'true') {
      // Send verification email if not already sent
      const verificationUrl = `${new URL(c.req.url).origin}/verify-email`;
      await emailVerificationService.resendVerificationEmail(user.id, verificationUrl);
      
      return c.json({
        success: false,
        message: 'Email verification required. A verification email has been sent to your email address.',
        requireEmailVerification: true
      }, 403);
    }
    
    // Check if MFA is required
    const mfaSettings = await mfaService.getMFASettings(user.id);
    const isMFAEnabled = mfaSettings && mfaSettings.enabled;
    
    // Check for risk-based MFA
    const mfaRequired = await mfaService.isMFARequired(user.id, clientIp, userAgent || '');
    
    if (isMFAEnabled || mfaRequired.required) {
      // Check if device is remembered and MFA can be skipped
      let skipMFA = false;
      
      if (rememberDevice) {
        const rememberDeviceToken = c.req.header('X-Remember-Device');
        if (rememberDeviceToken) {
          skipMFA = await mfaService.verifyRememberDeviceToken(user.id, rememberDeviceToken);
        }
      }
      
      if (!skipMFA) {
        // Generate MFA session token
        const mfaSessionToken = await generateMFASessionToken(user, rememberDevice);
        
        // Get available MFA methods
        const availableMethods = await mfaService.getAvailableMethods(user.id);
        
        return c.json({
          success: true,
          message: 'MFA verification required',
          requireMFA: true,
          mfaMethods: availableMethods,
          mfaToken: mfaSessionToken,
          riskFactors: mfaRequired.riskBased ? mfaRequired.factors : undefined
        });
      }
    }
    
    // Generate token
    const token = await generateToken(user.id, user.email, {
      tenantIds: [tenantId],
      primaryTenantId: tenantId,
      tenantId,
      rememberMe: rememberDevice
    });
    
    // Generate refresh token
    const refreshTokenResult = await generateRefreshToken(user.id, clientIp, {
      rememberMe: rememberDevice
    });
    
    // Generate remember device token if requested
    let rememberDeviceToken = null;
    if (rememberDevice) {
      rememberDeviceToken = await mfaService.generateRememberDeviceToken(user.id);
    }
    
    return c.json({
      success: true,
      accessToken: token,
      refreshToken: refreshTokenResult.token,
      rememberDeviceToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    logger.error('Login error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: "Login failed"
    }, 500);
  }
}

// Refresh access token
export async function refreshToken(c: Context) {
  try {
    const { refreshToken: token } = await c.req.json();
    
    if (!token) {
      return c.json({ success: false, message: 'Refresh token is required' }, 400);
    }
    
    // Verify refresh token
    const payload = await verifyRefreshToken(token);
    
    if (!payload) {
      return c.json({ success: false, message: 'Invalid refresh token' }, 401);
    }
    
    // Generate new access token
    const newAccessToken = await generateToken(payload.userId, payload.userId.toString(), {});
    
    return c.json({
      success: true,
      data: {
        token: newAccessToken,
        refreshToken: token,
        expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
      }
    });
  } catch (error) {
    logger.error('Refresh token error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: "Failed to refresh token"
    }, 500);
  }
}

// Logout
export async function logout(c: Context) {
  try {
    const authHeader = c.req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ success: false, message: 'Invalid authorization header' }, 400);
    }
    
    const token = authHeader.substring(7);
    
    // Blacklist the token
    await blacklistToken(token);
    
    // If refresh token is provided, revoke it
    const body = await c.req.json().catch(() => ({}));
    if (body.refreshToken) {
      const clientIp = getClientIp(c);
      await revokeRefreshToken(body.refreshToken, clientIp, 'User logout');
    }
    
    return c.json({
      success: true,
      message: 'Successfully logged out'
    });
  } catch (error) {
    logger.error('Logout error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: "Logout failed"
    }, 500);
  }
}

// Verify MFA
export async function verifyMFA(c: Context) {
  try {
    const { type, code, sessionToken } = await c.req.json();
    
    if (!sessionToken) {
      return c.json({
        success: false,
        message: 'MFA session token is required'
      }, 400);
    }
    
    // Verify the MFA session token
    const session = await verifyMFASessionToken(sessionToken);
    if (!session || !session.userId) {
      return c.json({
        success: false,
        message: 'Invalid or expired MFA session'
      }, 401);
    }
    
    // Get the user
    const userId = session.userId;
    const user = await userService.getUserById(userId);
    
    if (!user) {
      return c.json({
        success: false,
        message: 'User not found'
      }, 404);
    }
    
    // Get client IP for logging
    const clientIp = getClientIp(c);
    
    // Verify the MFA code based on the type
    let verificationResult;
    
    switch (type) {
      case MFAMethod.TOTP:
        verificationResult = await mfaService.verifyTOTP(userId, code);
        break;
        
      case MFAMethod.SMS:
      case MFAMethod.EMAIL:
        verificationResult = await mfaService.verifyCode(userId, code, type);
        break;
        
      case MFAMethod.BACKUP:
        verificationResult = await mfaService.verifyBackupCode(userId, code);
        break;
        
      case MFAMethod.WEBAUTHN:
        try {
          const credentialResponse = JSON.parse(code);
          // The webauthn service likely has a different verification method
          // This is a placeholder - you'll need to implement the actual verification
          const webAuthnResult = await webauthnService.verifyAuthentication(credentialResponse);
          verificationResult = { 
            success: webAuthnResult && webAuthnResult.userId === userId,
            message: webAuthnResult ? 'WebAuthn verification successful' : 'WebAuthn verification failed'
          };
        } catch (error) {
          logger.error('WebAuthn verification error', {
            error: error instanceof Error ? error.message : 'Unknown error',
            stack: error instanceof Error ? error.stack : undefined,
          });
          verificationResult = { success: false, message: 'WebAuthn verification failed' };
        }
        break;
        
      default:
        return c.json({
          success: false,
          message: 'Unsupported MFA method'
        }, 400);
    }
    
    if (!verificationResult.success) {
      logger.warn('Failed MFA attempt', {
        userId,
        mfaType: type,
        ip: clientIp
      });
      
      return c.json({
        success: false,
        message: verificationResult.message || 'Invalid verification code'
      }, 401);
    }
    
    // MFA successful, generate tokens
    const tenantId = c.get('tenantId');
    
    // Generate access token
    const accessToken = await generateToken(user.id, user.email, {
      tenantIds: [tenantId],
      primaryTenantId: tenantId,
      tenantId
    });
    
    // Generate refresh token
    const refreshTokenResult = await generateRefreshToken(user.id, clientIp, {
      rememberMe: session.rememberMe === true
    });
    
    // Log successful MFA verification
    logger.info('Successful MFA verification', {
      userId,
      mfaType: type,
      ip: clientIp
    });
    
    return c.json({
      success: true,
      message: 'MFA verification successful',
      accessToken,
      refreshToken: refreshTokenResult.token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    logger.error('MFA verification error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: 'MFA verification failed'
    }, 500);
  }
}

// OAuth login
export async function oauthLogin(c: Context) {
  try {
    const provider = c.req.param('provider');
    
    // Validate provider
    if (!['google', 'github', 'microsoft', 'facebook'].includes(provider)) {
      return c.json({ success: false, message: `Unsupported OAuth provider: ${provider}` }, 400);
    }
    
    // Get tenant ID from context
    const tenantId = c.get('tenantId');
    
    // Generate state parameter to prevent CSRF
    const state = nanoid();
    
    // Store state in session or cookie
    c.cookie('oauth_state', state, {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'Lax',
      maxAge: 60 * 10, // 10 minutes
    });
    
    // Get provider configuration
    const providerConfig = await ssoService.getProviderByName(tenantId, provider);
    
    if (!providerConfig) {
      return c.json({ success: false, message: `Provider ${provider} not configured for this tenant` }, 400);
    }
    
    // Generate redirect URL
    const redirectUrl = `${env.APP_URL}/auth/callback/${provider}`;
    
    // Get authorization URL
    const authUrl = await ssoService.generateAuthorizationUrl(tenantId, providerConfig.id, redirectUrl);
    
    if (!authUrl) {
      return c.json({ success: false, message: 'Failed to generate authorization URL' }, 500);
    }
    
    return c.json({ 
      success: true, 
      redirectUrl: authUrl,
    });
  } catch (error) {
    logger.error('OAuth login error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: "OAuth login failed"
    }, 500);
  }
}

// OAuth callback
export async function oauthCallback(c: Context) {
  try {
    const provider = c.req.param('provider');
    
    // Validate provider
    if (!['google', 'github', 'microsoft', 'facebook'].includes(provider)) {
      return c.json({ success: false, message: `Unsupported OAuth provider: ${provider}` }, 400);
    }
    
    // Get tenant ID from context
    const tenantId = c.get('tenantId');
    
    // Get authorization code and state from query parameters
    const code = c.req.query('code');
    const state = c.req.query('state');
    
    if (!code) {
      return c.json({ success: false, message: 'Authorization code is missing' }, 400);
    }
    
    // Verify state parameter to prevent CSRF
    const storedState = c.req.cookie('oauth_state');
    
    if (!state || state !== storedState) {
      return c.json({ success: false, message: 'Invalid state parameter' }, 400);
    }
    
    // Clear state cookie
    c.cookie('oauth_state', '', {
      maxAge: 0,
    });
    
    // Get client IP for logging
    const clientIp = getClientIp(c);
    
    // Exchange code for tokens and user info
    const result = await ssoService.handleOAuthCallback(code, state || '');
    
    if (!result || !result.user) {
      return c.json({ success: false, message: 'OAuth authentication failed' }, 400);
    }
    
    // Generate tokens
    const accessToken = await generateToken(result.user.id, result.user.email, {
      tenantIds: [tenantId],
      primaryTenantId: tenantId,
      tenantId
    });
    
    // Generate refresh token
    const refreshTokenResult = await generateRefreshToken(result.user.id, clientIp);
    
    // Create response object
    const response = {
      success: true,
      accessToken,
      refreshToken: refreshTokenResult.token,
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email
      }
    };
    
    // Add isNewUser flag if available
    if ('isNewUser' in result) {
      Object.assign(response, { isNewUser: result.isNewUser });
    }
    
    return c.json(response);
  } catch (error) {
    logger.error('OAuth callback error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: "OAuth authentication failed"
    }, 500);
  }
}

// Get WebAuthn authentication options for passwordless login
export async function getWebAuthnLoginOptions(c: Context) {
  try {
    // Get tenant ID from context
    const tenantId = c.get('tenantId');
    
    // Get email from request if provided (optional)
    const body = await c.req.json().catch(() => ({}));
    const email = body.email || undefined;
    
    // Generate authentication options
    const options = await webauthnService.generateLoginOptions(email, tenantId);
    
    return c.json({
      success: true,
      options
    });
  } catch (error) {
    logger.error('WebAuthn login options error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: "Failed to generate WebAuthn login options"
    }, 500);
  }
}

// Verify WebAuthn authentication for passwordless login
export async function verifyWebAuthnLogin(c: Context) {
  try {
    // Get tenant ID from context
    const tenantId = c.get('tenantId');
    
    // Get authentication response from request
    const { authenticationResponse } = await c.req.json();
    
    if (!authenticationResponse) {
      return c.json({
        success: false,
        message: "Authentication response is required"
      }, 400);
    }
    
    // Verify authentication
    const verification = await webauthnService.verifyAuthentication(authenticationResponse);
    
    if (!verification || !verification.userId) {
      return c.json({
        success: false,
        message: "Authentication failed"
      }, 401);
    }
    
    // Get user
    const user = await userService.getUserById(verification.userId);
    
    if (!user) {
      return c.json({
        success: false,
        message: "User not found"
      }, 404);
    }
    
    // Get client IP for logging
    const clientIp = getClientIp(c);
    
    // Generate token
    const token = await generateToken(user.id, user.email, {
      tenantIds: [tenantId],
      primaryTenantId: tenantId,
      tenantId
    });
    
    // Generate refresh token
    const refreshTokenResult = await generateRefreshToken(user.id, clientIp);
    
    return c.json({
      success: true,
      accessToken: token,
      refreshToken: refreshTokenResult.token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    logger.error('WebAuthn login verification error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    return c.json({
      success: false,
      message: "WebAuthn authentication failed"
    }, 500);
  }
}

// Helper functions
async function generateMFASessionToken(user: any, rememberMe: boolean = false) {
  const payload = {
    userId: user.id,
    email: user.email,
    tenantId: user.tenantId,
    rememberMe,
    exp: Math.floor(Date.now() / 1000) + 60 * 10, // 10 minutes
  };
  
  const secret = new TextEncoder().encode(env.JWT_SECRET);
  return await new jose.SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(secret);
}

async function verifyMFASessionToken(token: string) {
  try {
    const secret = new TextEncoder().encode(env.JWT_SECRET);
    const { payload } = await jose.jwtVerify(token, secret);
    return payload as { userId: string; email: string; tenantId: string; rememberMe?: boolean };
  } catch (error) {
    return null;
  }
}

/**
 * Get user session analytics
 */
export async function getUserSessionAnalytics(c: Context) {
  try {
    const userId = c.get('userId');
    if (!userId) {
      return c.json({ success: false, message: 'Unauthorized' }, 401);
    }

    const analytics = await sessionManager.getUserSessionAnalytics(userId);

    return c.json({
      success: true,
      data: analytics
    });
  } catch (error) {
    logger.error('Error getting user session analytics', { error });
    return c.json({ 
      success: false, 
      message: 'Failed to get session analytics' 
    }, 500);
  }
}

/**
 * Get global session analytics (admin only)
 */
export async function getGlobalSessionAnalytics(c: Context) {
  try {
    const analytics = await sessionManager.getGlobalSessionAnalytics();

    return c.json({
      success: true,
      data: analytics
    });
  } catch (error) {
    logger.error('Error getting global session analytics', { error });
    return c.json({ 
      success: false, 
      message: 'Failed to get global session analytics' 
    }, 500);
  }
}

/**
 * Get user's active sessions
 */
export async function getUserActiveSessions(c: Context) {
  try {
    const userId = c.get('userId');
    if (!userId) {
      return c.json({ success: false, message: 'Unauthorized' }, 401);
    }

    const sessions = await sessionManager.getUserActiveSessions(userId);

    return c.json({
      success: true,
      data: { sessions }
    });
  } catch (error) {
    logger.error('Error getting user active sessions', { error });
    return c.json({ 
      success: false, 
      message: 'Failed to get active sessions' 
    }, 500);
  }
}

/**
 * Terminate a specific session
 */
export async function terminateSession(c: Context) {
  try {
    const userId = c.get('userId');
    const sessionId = c.req.param('sessionId');
    
    if (!userId) {
      return c.json({ success: false, message: 'Unauthorized' }, 401);
    }

    if (!sessionId) {
      return c.json({ success: false, message: 'Session ID is required' }, 400);
    }

    // Verify the session belongs to the user
    const session = await sessionManager.getSession(sessionId);
    if (!session || session.userId !== userId) {
      return c.json({ success: false, message: 'Session not found' }, 404);
    }

    const success = await sessionManager.terminateSession(sessionId, 'user_terminated');

    return c.json({
      success,
      message: success ? 'Session terminated successfully' : 'Failed to terminate session'
    });
  } catch (error) {
    logger.error('Error terminating session', { error });
    return c.json({ 
      success: false, 
      message: 'Failed to terminate session' 
    }, 500);
  }
}

/**
 * Terminate all sessions except current
 */
export async function terminateAllOtherSessions(c: Context) {
  try {
    const userId = c.get('userId');
    const currentSessionId = c.get('sessionId'); // From JWT payload
    
    if (!userId) {
      return c.json({ success: false, message: 'Unauthorized' }, 401);
    }

    const terminatedCount = await sessionManager.terminateAllUserSessions(userId, currentSessionId);

    return c.json({
      success: true,
      message: `${terminatedCount} sessions terminated successfully`,
      data: { terminatedCount }
    });
  } catch (error) {
    logger.error('Error terminating all other sessions', { error });
    return c.json({ 
      success: false, 
      message: 'Failed to terminate sessions' 
    }, 500);
  }
}

/**
 * Detect suspicious activity for current session
 */
export async function detectSuspiciousActivity(c: Context) {
  try {
    const sessionId = c.get('sessionId');
    
    if (!sessionId) {
      return c.json({ success: false, message: 'No active session' }, 401);
    }

    const alerts = await sessionManager.detectSuspiciousActivity(sessionId);

    return c.json({
      success: true,
      data: { alerts }
    });
  } catch (error) {
    logger.error('Error detecting suspicious activity', { error });
    return c.json({ 
      success: false, 
      message: 'Failed to detect suspicious activity' 
    }, 500);
  }
}

/**
 * Refresh session with new tokens
 */
export async function refreshSession(c: Context) {
  try {
    const { refreshToken } = await c.req.json();
    
    if (!refreshToken) {
      return c.json({ success: false, message: 'Refresh token is required' }, 400);
    }

    // Get device info from request
    const userAgent = c.req.header('User-Agent') || 'unknown';
    const ipAddress = getClientIp(c);
    
    const deviceInfo = {
      fingerprint: sessionManager.generateDeviceFingerprint(userAgent, ipAddress),
      userAgent,
      ipAddress,
      ...sessionManager.parseUserAgent(userAgent)
    };

    const tokens = await sessionManager.refreshTokens(refreshToken, deviceInfo);

    if (!tokens) {
      return c.json({ success: false, message: 'Invalid or expired refresh token' }, 401);
    }

    return c.json({
      success: true,
      data: tokens
    });
  } catch (error) {
    logger.error('Error refreshing session', { error });
    return c.json({ 
      success: false, 
      message: 'Failed to refresh session' 
    }, 500);
  }
}

// Session analytics schemas
export const sessionAnalyticsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    totalSessions: z.number(),
    averageDuration: z.number(),
    longestSession: z.number(),
    shortestSession: z.number(),
    sessionsByDevice: z.record(z.number()),
    sessionsByTrustLevel: z.record(z.number()),
    mfaVerifiedSessions: z.number(),
    suspiciousSessions: z.number()
  })
});

export const globalSessionAnalyticsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    totalActiveSessions: z.number(),
    uniqueUsers: z.number(),
    uniqueDevices: z.number(),
    averageSessionDuration: z.number(),
    sessionsByTrustLevel: z.record(z.number()),
    sessionsByPlatform: z.record(z.number()),
    suspiciousSessionsCount: z.number(),
    highRiskSessionsCount: z.number(),
    mfaVerifiedSessions: z.number(),
    lastUpdated: z.string().datetime()
  })
});

export const activeSessionsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    sessions: z.array(z.object({
      sessionId: z.string(),
      deviceInfo: z.object({
        platform: z.string().optional(),
        browser: z.string().optional(),
        isMobile: z.boolean(),
        ipAddress: z.string(),
        location: z.object({
          country: z.string().optional(),
          region: z.string().optional(),
          city: z.string().optional()
        }).optional()
      }),
      securityContext: z.object({
        riskScore: z.number(),
        trustLevel: z.enum(['low', 'medium', 'high']),
        mfaVerified: z.boolean(),
        suspiciousActivity: z.boolean()
      }),
      createdAt: z.string().datetime(),
      lastActivity: z.string().datetime()
    }))
  })
});

export const suspiciousActivityResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    alerts: z.array(z.object({
      type: z.string(),
      severity: z.enum(['low', 'medium', 'high', 'critical']),
      description: z.string(),
      sessionId: z.string(),
      data: z.record(z.any())
    }))
  })
});

export const refreshSessionSchema = z.object({
  refreshToken: z.string()
});

export const refreshSessionResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    accessToken: z.string(),
    refreshToken: z.string(),
    expiresIn: z.number(),
    tokenType: z.literal('Bearer')
  }).optional(),
  message: z.string().optional()
});
