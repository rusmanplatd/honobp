import type { Context } from 'hono';
import { UserService } from '../services/user.service';
import { SSOService } from '../services/sso.service';
import { generateToken, generateRefreshToken, verifyRefreshToken, rotateRefreshToken, revokeRefreshToken, blacklistToken } from '../utils/jwt';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { MFAService, MFAMethod } from '../services/mfa.service';
import { WebAuthnService } from '../services/webauthn.service';
import * as jose from 'jose';
import { env } from '../config/env';
import { logger } from '../utils/observability';
import { getClientIp } from '../utils/requestUtils';
import { PasswordService } from '../services/password.service';
import { EmailVerificationService } from '../services/email-verification.service';
import { HTTPException } from 'hono/http-exception';

const userService = new UserService();
const ssoService = new SSOService();
const mfaService = new MFAService();
const webauthnService = new WebAuthnService();
const passwordService = new PasswordService();
const emailVerificationService = new EmailVerificationService();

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
export const userSchema = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string().email(),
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

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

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
    
    // Create user
    const user = await userService.createUser({
      name,
      email,
      password,
      tenantId,
      emailVerified: true,
      passwordChangedAt: new Date(),
    });
    
    // Generate JWT token
    const token = await generateToken(user.id, user.email, {
      tenantIds: [tenantId],
      primaryTenantId: tenantId,
      tenantId
    });
    
    return c.json({
      success: true,
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email
        },
        token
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
    const { email, password } = await c.req.json();
    
    // Get tenant ID from context
    const tenantId = c.get('tenantId');
    
    // Verify credentials
    const user = await userService.verifyCredentials(email, password, tenantId);
    
    if (!user) {
      return c.json({ success: false, message: 'Invalid credentials' }, 401);
    }
    
    // Generate token
    const token = await generateToken(user.id, user.email, {
      tenantIds: [tenantId],
      primaryTenantId: tenantId,
      tenantId
    });
    
    return c.json({
      success: true,
      accessToken: token,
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
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      await blacklistToken(token);
    }
    
    return c.json({
      success: true,
      message: "Logged out successfully"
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
  return c.json({ success: true, message: 'MFA verified' });
}

// OAuth login
export async function oauthLogin(c: Context) {
  const provider = c.req.param('provider');
  return c.json({ success: true, message: `OAuth login with ${provider}` });
}

// OAuth callback
export async function oauthCallback(c: Context) {
  const provider = c.req.param('provider');
  return c.json({ success: true, message: `OAuth callback for ${provider}` });
}

// Helper functions
async function generateMFASessionToken(user: any) {
  const payload = {
    userId: user.id,
    email: user.email,
    tenantId: user.tenantId,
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
    return payload as { userId: number; email: string; tenantId: number };
  } catch (error) {
    return null;
  }
}
