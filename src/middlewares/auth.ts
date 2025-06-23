import type { Context, Next } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { db } from '../db/index';
import { extractToken, verifyToken, verifyJWT, createJWT } from '../utils/jwt';
import { users, userTenants, userSessions, userDevices, auditLogs } from '../db/schema';
import { eq, and, gt, desc, lt } from 'drizzle-orm';
import * as permissionService from '../services/permission.service';
import { UserService } from '../services/user.service';
import { env } from '../config/env';
import { logger } from '../utils/observability';
import { getTenantId } from '../utils/tenantUtils';
import { getCachedUserPermissions } from '../utils/permissionCache';
import { getCache } from '../utils/cache';
import { ulid } from 'ulid';
import { UAParser } from 'ua-parser-js';
import { createHash } from 'crypto';

const userService = new UserService();
const authCache = getCache('auth');
const sessionCache = getCache('sessions');
const deviceCache = getCache('devices');
const riskCache = getCache('risk');

// Define a custom user type for the context
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  tenantIds: string[];
  primaryTenantId: string | null;
  currentTenantId: string | null;
  roles: string[];
  sessionId?: string;
  deviceId?: string;
  lastActivityAt?: Date;
  ipAddress?: string;
  userAgent?: string;
  deviceFingerprint?: string;
  riskScore?: number;
  trustLevel?: 'high' | 'medium' | 'low';
  requiresMfa?: boolean;
  permissions?: string[];
}

// Enhanced session data interface
export interface SessionData {
  id: string;
  userId: string;
  deviceId: string;
  ipAddress: string;
  userAgent: string;
  deviceFingerprint: string;
  createdAt: Date;
  lastActivityAt: Date;
  expiresAt: Date;
  isActive: boolean;
  riskScore: number;
  trustLevel: 'high' | 'medium' | 'low';
  metadata: {
    location?: string;
    deviceType?: string;
    browserName?: string;
    browserVersion?: string;
    osName?: string;
    osVersion?: string;
    screenResolution?: string;
    timezone?: string;
    language?: string;
  };
  flags: {
    suspicious?: boolean;
    newDevice?: boolean;
    newLocation?: boolean;
    concurrent?: boolean;
  };
}

// Device information interface
export interface DeviceInfo {
  id: string;
  userId: string;
  fingerprint: string;
  trusted: boolean;
  name?: string;
  type: 'desktop' | 'mobile' | 'tablet' | 'unknown';
  browser: string;
  os: string;
  firstSeenAt: Date;
  lastSeenAt: Date;
  lastIpAddress: string;
  sessionCount: number;
  riskScore: number;
  metadata: Record<string, any>;
}

// Risk assessment interface
export interface RiskAssessment {
  score: number; // 0-100, higher is more risky
  level: 'low' | 'medium' | 'high' | 'critical';
  factors: string[];
  requiresAdditionalAuth: boolean;
  allowAccess: boolean;
  recommendations: string[];
}

// Security event types
export enum SecurityEventType {
  LOGIN_SUCCESS = 'login_success',
  LOGIN_FAILED = 'login_failed',
  LOGOUT = 'logout',
  SESSION_EXPIRED = 'session_expired',
  DEVICE_NEW = 'device_new',
  DEVICE_SUSPICIOUS = 'device_suspicious',
  LOCATION_NEW = 'location_new',
  CONCURRENT_SESSION = 'concurrent_session',
  RISK_HIGH = 'risk_high',
  UNAUTHORIZED_ACCESS = 'unauthorized_access',
  TOKEN_BLACKLISTED = 'token_blacklisted',
  MFA_REQUIRED = 'mfa_required',
  PERMISSION_DENIED = 'permission_denied'
}

// Extend the Hono types to include our custom properties
declare module 'hono' {
  interface ContextVariableMap {
    user: AuthUser;
    token: string;
    tokenExpiration?: number;
    tokenNearExpiry?: boolean;
    permissions?: string[];
    session?: SessionData;
    deviceInfo?: DeviceInfo;
    deviceTrusted?: boolean;
    riskAssessment?: RiskAssessment;
    securityContext?: {
      ipAddress: string;
      userAgent: string;
      deviceFingerprint: string;
      geolocation?: string;
      requiresStepUp?: boolean;
    };
  }
}

/**
 * Enhanced authentication middleware with comprehensive security features
 */
export const authMiddleware = async (c: Context, next: Next) => {
  const startTime = Date.now();
  
  try {
    // Get authorization header
    const authHeader = c.req.header('authorization');
    
    if (!authHeader) {
      throw new HTTPException(401, { message: 'Authorization header missing' });
    }
    
    // Check if it's a Bearer token
    if (!authHeader.startsWith('Bearer ')) {
      throw new HTTPException(401, { message: 'Invalid authorization format' });
    }
    
    // Extract token
    const token = authHeader.slice(7);
    
    if (!token) {
      throw new HTTPException(401, { message: 'Token missing' });
    }
    
    // Check token blacklist cache
    const isBlacklisted = await authCache.get(`blacklist:${token}`);
    if (isBlacklisted) {
      await logSecurityEvent(null, SecurityEventType.TOKEN_BLACKLISTED, {
        token: token.substring(0, 10) + '...',
        ipAddress: getClientIP(c),
        userAgent: c.req.header('user-agent')
      });
      throw new HTTPException(401, { message: 'Token has been revoked' });
    }
    
    // Verify token
    const payload = await verifyJWT(token);
    
    if (!payload || !payload.sub) {
      throw new HTTPException(401, { message: 'Invalid token' });
    }
    
    const userId = payload.sub;
    const sessionId = payload.sessionId;
    
    // Get request metadata
    const ipAddress = getClientIP(c);
    const userAgent = c.req.header('user-agent') || '';
    const deviceFingerprint = c.req.header('x-device-fingerprint') || generateDeviceFingerprint(ipAddress, userAgent);
    
    // Check for concurrent session limits
    await checkConcurrentSessions(userId, sessionId);
    
    // Validate session if present
    let sessionData: SessionData | null = null;
    if (sessionId) {
      sessionData = await validateSession(sessionId, userId, ipAddress, userAgent);
      if (!sessionData) {
        await logSecurityEvent(userId, SecurityEventType.SESSION_EXPIRED, {
          sessionId,
          ipAddress,
          userAgent
        });
        throw new HTTPException(401, { message: 'Invalid or expired session' });
      }
    }
    
    // Get user's tenant IDs and validate access
    const userTenantsList = await db
      .select({ tenantId: userTenants.tenantId, isPrimary: userTenants.isPrimary })
      .from(userTenants)
      .where(eq(userTenants.userId, userId));
    
    const tenantIds = userTenantsList.map(ut => ut.tenantId);
    const primaryTenantId = userTenantsList.find(ut => ut.isPrimary)?.tenantId || null;
    
    // Check if token is for the correct tenant
    const tenantId = getTenantId(c);
    
    // If a tenant is specified in the context, make sure the user belongs to it
    if (tenantId !== undefined && !tenantIds.includes(tenantId)) {
      await logSecurityEvent(userId, SecurityEventType.UNAUTHORIZED_ACCESS, {
        attemptedTenant: tenantId,
        userTenants: tenantIds,
        ipAddress,
        userAgent,
        reason: 'tenant_access_denied'
      });
      throw new HTTPException(403, { message: 'User does not have access to this tenant' });
    }
    
    // Get user details for enhanced context
    const userDetails = await db
      .select({ 
        name: users.name, 
        email: users.email, 
        lastActiveAt: users.lastActiveAt,
        active: users.active,
        emailVerified: users.emailVerified,
        lockedUntil: users.lockedUntil
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
      .then(rows => rows[0]);
    
    if (!userDetails) {
      throw new HTTPException(401, { message: 'User not found' });
    }
    
    // Check if user is active and not locked
    if (!userDetails.active) {
      await logSecurityEvent(userId, SecurityEventType.UNAUTHORIZED_ACCESS, {
        reason: 'account_disabled',
        ipAddress,
        userAgent
      });
      throw new HTTPException(403, { message: 'Account is disabled' });
    }
    
    if (userDetails.lockedUntil && new Date() < userDetails.lockedUntil) {
      await logSecurityEvent(userId, SecurityEventType.UNAUTHORIZED_ACCESS, {
        reason: 'account_locked',
        lockedUntil: userDetails.lockedUntil,
        ipAddress,
        userAgent
      });
      throw new HTTPException(423, { message: 'Account is temporarily locked' });
    }
    
    // Check email verification if required
    if (env.REQUIRE_EMAIL_VERIFICATION && !userDetails.emailVerified) {
      throw new HTTPException(403, { message: 'Email verification required' });
    }
    
    // Get or create device information
    const deviceInfo = await getOrCreateDeviceInfo(userId, deviceFingerprint, userAgent, ipAddress);
    
    // Perform comprehensive risk assessment
    const riskAssessment = await assessLoginRisk(userId, ipAddress, userAgent, deviceFingerprint, deviceInfo, sessionData);
    
    // Check if risk level requires additional authentication
    if (riskAssessment.requiresAdditionalAuth) {
      await logSecurityEvent(userId, SecurityEventType.MFA_REQUIRED, {
        riskScore: riskAssessment.score,
        riskLevel: riskAssessment.level,
        factors: riskAssessment.factors,
        ipAddress,
        userAgent
      });
      
      // Set header to indicate MFA is required
      c.header('X-MFA-Required', 'true');
      c.header('X-Risk-Level', riskAssessment.level);
      
      if (!riskAssessment.allowAccess) {
        throw new HTTPException(403, { 
          message: 'Additional authentication required due to security risk',
          cause: {
            riskLevel: riskAssessment.level,
            factors: riskAssessment.factors,
            recommendations: riskAssessment.recommendations
          }
        });
      }
    }
    
    // Update session activity if session exists
    if (sessionData) {
      await updateSessionActivity(sessionData.id, riskAssessment.score, {
        location: await getLocationFromIP(ipAddress),
        lastRequestPath: c.req.path,
        lastRequestMethod: c.req.method
      });
    }
    
    // Get user permissions with caching
    const permissions = await getCachedUserPermissions(userId, tenantId || primaryTenantId);
    
    // Update device last seen
    await updateDeviceLastSeen(deviceInfo.id, ipAddress);
    
    // Set enhanced user context
    const authUser: AuthUser = {
      id: userId,
      email: userDetails.email,
      name: userDetails.name,
      tenantIds,
      primaryTenantId,
      currentTenantId: tenantId || null,
      roles: payload.roles || [],
      sessionId: sessionData?.id,
      deviceId: deviceInfo.id,
      lastActivityAt: userDetails.lastActiveAt,
      ipAddress,
      userAgent,
      deviceFingerprint,
      riskScore: riskAssessment.score,
      trustLevel: riskAssessment.level === 'low' ? 'high' : riskAssessment.level === 'medium' ? 'medium' : 'low',
      requiresMfa: riskAssessment.requiresAdditionalAuth,
      permissions
    };
    
    // Set context variables
    c.set('user', authUser);
    c.set('token', token);
    c.set('session', sessionData);
    c.set('deviceInfo', deviceInfo);
    c.set('riskAssessment', riskAssessment);
    c.set('deviceTrusted', deviceInfo.trusted);
    c.set('permissions', permissions);
    c.set('securityContext', {
      ipAddress,
      userAgent,
      deviceFingerprint,
      geolocation: await getLocationFromIP(ipAddress),
      requiresStepUp: riskAssessment.requiresAdditionalAuth
    });
    
    // Check token expiration and set near-expiry flag
    if (payload.exp) {
      const expirationTime = payload.exp * 1000;
      const timeUntilExpiry = expirationTime - Date.now();
      const nearExpiryThreshold = 5 * 60 * 1000; // 5 minutes
      
      c.set('tokenExpiration', expirationTime);
      c.set('tokenNearExpiry', timeUntilExpiry < nearExpiryThreshold);
      
      if (timeUntilExpiry < nearExpiryThreshold) {
        c.header('X-Token-Near-Expiry', 'true');
        c.header('X-Token-Expires-In', Math.floor(timeUntilExpiry / 1000).toString());
      }
    }
    
    // Log successful authentication
    await logSecurityEvent(userId, SecurityEventType.LOGIN_SUCCESS, {
      sessionId: sessionData?.id,
      deviceId: deviceInfo.id,
      riskScore: riskAssessment.score,
      trustLevel: authUser.trustLevel,
      ipAddress,
      userAgent,
      tenantId: tenantId || primaryTenantId,
      duration: Date.now() - startTime
    });
    
    // Proceed to next middleware
    await next();
    
  } catch (error) {
    // Log authentication failure
    const ipAddress = getClientIP(c);
    const userAgent = c.req.header('user-agent') || '';
    
    await logSecurityEvent(null, SecurityEventType.LOGIN_FAILED, {
      error: error instanceof Error ? error.message : 'Unknown error',
      ipAddress,
      userAgent,
      duration: Date.now() - startTime
    });
    
    // Re-throw the error to be handled by error middleware
    throw error;
  }
};

/**
 * Optional authentication middleware - doesn't throw on missing auth
 */
export const optionalAuthMiddleware = async (c: Context, next: Next) => {
  try {
    await authMiddleware(c, next);
  } catch (error) {
    if (error instanceof HTTPException && error.status === 401) {
      // Continue without authentication
      await next();
    } else {
      throw error;
    }
  }
};

/**
 * Session-based authentication middleware
 */
export const sessionAuthMiddleware = async (c: Context, next: Next) => {
  const sessionId = c.req.header('x-session-id') || c.req.cookie('session-id');
  
  if (!sessionId) {
    throw new HTTPException(401, { message: 'Session ID missing' });
  }
  
  const sessionData = await sessionCache.get<SessionData>(`session:${sessionId}`);
  
  if (!sessionData || !sessionData.isActive || new Date() > sessionData.expiresAt) {
    throw new HTTPException(401, { message: 'Invalid or expired session' });
  }
  
  // Update session activity
  await updateSessionActivity(sessionId, sessionData.riskScore);
  
  // Get user data and set context
  const user = await userService.findById(sessionData.userId);
  if (!user) {
    throw new HTTPException(401, { message: 'User not found' });
  }
  
  c.set('user', {
    id: user.id,
    email: user.email,
    name: user.name,
    tenantIds: [], // Would need to fetch from userTenants
    primaryTenantId: null,
    currentTenantId: null,
    roles: [],
    sessionId: sessionData.id
  } as AuthUser);
  
  c.set('session', sessionData);
  
  await next();
};

/**
 * Refresh token middleware
 */
export const refreshTokenMiddleware = async (c: Context, next: Next) => {
  const refreshToken = c.req.header('x-refresh-token') || c.req.cookie('refresh-token');
  
  if (!refreshToken) {
    throw new HTTPException(401, { message: 'Refresh token missing' });
  }
  
  try {
    const payload = await verifyJWT(refreshToken);
    
    if (!payload || !payload.sub || payload.type !== 'refresh') {
      throw new HTTPException(401, { message: 'Invalid refresh token' });
    }
    
    // Check if refresh token is blacklisted
    const isBlacklisted = await authCache.get(`blacklist:${refreshToken}`);
    if (isBlacklisted) {
      throw new HTTPException(401, { message: 'Refresh token has been revoked' });
    }
    
    // Generate new access token
    const newAccessToken = await createJWT({
      sub: payload.sub,
      roles: payload.roles,
      sessionId: payload.sessionId
    });
    
    c.set('token', newAccessToken);
    c.header('X-New-Access-Token', newAccessToken);
    
    await next();
  } catch (error) {
    throw new HTTPException(401, { message: 'Invalid refresh token' });
  }
};

/**
 * Permission-based middleware factories
 */
export function hasPermission(permissionName: string) {
  return async (c: Context, next: Next) => {
    const user = c.get('user');
    const permissions = c.get('permissions') || [];
    
    if (!user) {
      throw new HTTPException(401, { message: 'Authentication required' });
    }
    
    if (!permissions.includes(permissionName)) {
      await logSecurityEvent(user.id, SecurityEventType.PERMISSION_DENIED, {
        requiredPermission: permissionName,
        userPermissions: permissions,
        ipAddress: user.ipAddress,
        userAgent: user.userAgent
      });
      throw new HTTPException(403, { message: `Permission '${permissionName}' required` });
    }
    
    await next();
  };
}

export function hasAnyPermission(permissionNames: string[]) {
  return async (c: Context, next: Next) => {
    const user = c.get('user');
    const permissions = c.get('permissions') || [];
    
    if (!user) {
      throw new HTTPException(401, { message: 'Authentication required' });
    }
    
    const hasAny = permissionNames.some(permission => permissions.includes(permission));
    
    if (!hasAny) {
      await logSecurityEvent(user.id, SecurityEventType.PERMISSION_DENIED, {
        requiredPermissions: permissionNames,
        userPermissions: permissions,
        ipAddress: user.ipAddress,
        userAgent: user.userAgent
      });
      throw new HTTPException(403, { message: `One of permissions [${permissionNames.join(', ')}] required` });
    }
    
    await next();
  };
}

export function hasAllPermissions(permissionNames: string[]) {
  return async (c: Context, next: Next) => {
    const user = c.get('user');
    const permissions = c.get('permissions') || [];
    
    if (!user) {
      throw new HTTPException(401, { message: 'Authentication required' });
    }
    
    const hasAll = permissionNames.every(permission => permissions.includes(permission));
    
    if (!hasAll) {
      await logSecurityEvent(user.id, SecurityEventType.PERMISSION_DENIED, {
        requiredPermissions: permissionNames,
        userPermissions: permissions,
        ipAddress: user.ipAddress,
        userAgent: user.userAgent
      });
      throw new HTTPException(403, { message: `All permissions [${permissionNames.join(', ')}] required` });
    }
    
    await next();
  };
}

export function hasRole(roleName: string) {
  return async (c: Context, next: Next) => {
    const user = c.get('user');
    
    if (!user) {
      throw new HTTPException(401, { message: 'Authentication required' });
    }
    
    if (!user.roles.includes(roleName)) {
      await logSecurityEvent(user.id, SecurityEventType.PERMISSION_DENIED, {
        requiredRole: roleName,
        userRoles: user.roles,
        ipAddress: user.ipAddress,
        userAgent: user.userAgent
      });
      throw new HTTPException(403, { message: `Role '${roleName}' required` });
    }
    
    await next();
  };
}

export function hasAnyRole(roleNames: string[]) {
  return async (c: Context, next: Next) => {
    const user = c.get('user');
    
    if (!user) {
      throw new HTTPException(401, { message: 'Authentication required' });
    }
    
    const hasAny = roleNames.some(role => user.roles.includes(role));
    
    if (!hasAny) {
      await logSecurityEvent(user.id, SecurityEventType.PERMISSION_DENIED, {
        requiredRoles: roleNames,
        userRoles: user.roles,
        ipAddress: user.ipAddress,
        userAgent: user.userAgent
      });
      throw new HTTPException(403, { message: `One of roles [${roleNames.join(', ')}] required` });
    }
    
    await next();
  };
}

/**
 * Risk-based middleware
 */
export function requireLowRisk() {
  return async (c: Context, next: Next) => {
    const riskAssessment = c.get('riskAssessment');
    
    if (!riskAssessment || riskAssessment.level !== 'low') {
      throw new HTTPException(403, { 
        message: 'Low risk level required for this operation',
        cause: { currentRiskLevel: riskAssessment?.level || 'unknown' }
      });
    }
    
    await next();
  };
}

export function requireTrustedDevice() {
  return async (c: Context, next: Next) => {
    const deviceTrusted = c.get('deviceTrusted');
    
    if (!deviceTrusted) {
      throw new HTTPException(403, { message: 'Trusted device required for this operation' });
    }
    
    await next();
  };
}

/**
 * Admin-only middleware
 */
export const adminOnly = async (c: Context, next: Next) => {
  const user = c.get('user');
  
  if (!user) {
    throw new HTTPException(401, { message: 'Authentication required' });
  }
  
  // Check if user has admin role or permission
  const isAdmin = user.roles.includes('admin') || user.roles.includes('super_admin');
  const permissions = c.get('permissions') || [];
  const hasAdminPermission = permissions.includes('admin:*') || permissions.includes('system:admin');
  
  if (!isAdmin && !hasAdminPermission) {
    await logSecurityEvent(user.id, SecurityEventType.UNAUTHORIZED_ACCESS, {
      reason: 'admin_access_denied',
      userRoles: user.roles,
      userPermissions: permissions,
      ipAddress: user.ipAddress,
      userAgent: user.userAgent
    });
    throw new HTTPException(403, { message: 'Administrator access required' });
  }
  
  await next();
};

/**
 * Utility functions
 */
function getClientIP(c: Context): string {
  // Try multiple headers for getting real client IP
  const xForwardedFor = c.req.header('x-forwarded-for');
  const xRealIP = c.req.header('x-real-ip');
  const cfConnectingIP = c.req.header('cf-connecting-ip');
  const xClientIP = c.req.header('x-client-ip');
  
  if (xForwardedFor) {
    // X-Forwarded-For can contain multiple IPs, get the first one
    return xForwardedFor.split(',')[0].trim();
  }
  
  return cfConnectingIP || xRealIP || xClientIP || '127.0.0.1';
}

function generateDeviceFingerprint(ipAddress: string, userAgent: string): string {
  const data = `${ipAddress}:${userAgent}`;
  return createHash('sha256').update(data).digest('hex').substring(0, 32);
}

async function validateSession(
  sessionId: string, 
  userId: string | null, 
  ipAddress: string, 
  userAgent: string
): Promise<SessionData | null> {
  try {
    // Try to get from cache first
    let sessionData = await sessionCache.get<SessionData>(`session:${sessionId}`);
    
    if (!sessionData) {
      // Fallback to database
      const dbSession = await db
        .select()
        .from(userSessions)
        .where(eq(userSessions.id, sessionId))
        .limit(1)
        .then(rows => rows[0]);
      
      if (!dbSession) return null;
      
      sessionData = {
        id: dbSession.id,
        userId: dbSession.userId,
        deviceId: dbSession.deviceId || '',
        ipAddress: dbSession.ipAddress || '',
        userAgent: dbSession.userAgent || '',
        deviceFingerprint: dbSession.deviceFingerprint || '',
        createdAt: dbSession.createdAt,
        lastActivityAt: dbSession.lastActivityAt || dbSession.createdAt,
        expiresAt: dbSession.expiresAt,
        isActive: dbSession.isActive,
        riskScore: 0,
        trustLevel: 'medium',
        metadata: (dbSession.metadata as any) || {},
        flags: {}
      };
      
      // Cache the session data
      await sessionCache.set(`session:${sessionId}`, sessionData, 3600); // 1 hour cache
    }
    
    // Validate session
    if (!sessionData.isActive) return null;
    if (new Date() > sessionData.expiresAt) return null;
    if (userId && sessionData.userId !== userId) return null;
    
    // Check for suspicious activity
    const ipChanged = sessionData.ipAddress !== ipAddress;
    const userAgentChanged = sessionData.userAgent !== userAgent;
    
    if (ipChanged || userAgentChanged) {
      sessionData.flags.suspicious = true;
      sessionData.riskScore = Math.min(sessionData.riskScore + 20, 100);
      
      // Log suspicious activity
      await logSecurityEvent(sessionData.userId, SecurityEventType.DEVICE_SUSPICIOUS, {
        sessionId,
        originalIP: sessionData.ipAddress,
        currentIP: ipAddress,
        originalUserAgent: sessionData.userAgent,
        currentUserAgent: userAgent,
        ipChanged,
        userAgentChanged
      });
    }
    
    return sessionData;
  } catch (error) {
    logger.error('Session validation error', { sessionId, error });
    return null;
  }
}

async function updateSessionActivity(sessionId: string, riskScore: number, metadata?: Record<string, any>): Promise<void> {
  try {
    const now = new Date();
    
    // Update database
    await db
      .update(userSessions)
      .set({ 
        lastActivityAt: now,
        metadata: metadata ? JSON.stringify(metadata) : undefined
      })
      .where(eq(userSessions.id, sessionId));
    
    // Update cache
    const cachedSession = await sessionCache.get<SessionData>(`session:${sessionId}`);
    if (cachedSession) {
      cachedSession.lastActivityAt = now;
      cachedSession.riskScore = riskScore;
      if (metadata) {
        cachedSession.metadata = { ...cachedSession.metadata, ...metadata };
      }
      await sessionCache.set(`session:${sessionId}`, cachedSession, 3600);
    }
  } catch (error) {
    logger.error('Session activity update error', { sessionId, error });
  }
}

async function getOrCreateDeviceInfo(
  userId: string, 
  fingerprint: string, 
  userAgent: string, 
  ipAddress: string
): Promise<DeviceInfo> {
  try {
    // Try to get from cache first
    let deviceInfo = await deviceCache.get<DeviceInfo>(`device:${fingerprint}`);
    
    if (!deviceInfo) {
      // Check database
      const dbDevice = await db
        .select()
        .from(userDevices)
        .where(and(
          eq(userDevices.userId, userId),
          eq(userDevices.fingerprint, fingerprint)
        ))
        .limit(1)
        .then(rows => rows[0]);
      
      if (dbDevice) {
        deviceInfo = {
          id: dbDevice.id,
          userId: dbDevice.userId,
          fingerprint: dbDevice.fingerprint,
          trusted: dbDevice.trusted,
          name: dbDevice.name || undefined,
          type: (dbDevice.type as any) || 'unknown',
          browser: dbDevice.browser || '',
          os: dbDevice.os || '',
          firstSeenAt: dbDevice.firstSeenAt,
          lastSeenAt: dbDevice.lastSeenAt,
          lastIpAddress: dbDevice.lastIpAddress || '',
          sessionCount: dbDevice.sessionCount || 0,
          riskScore: 0,
          metadata: (dbDevice.metadata as any) || {}
        };
      } else {
        // Create new device
        const parser = new UAParser(userAgent);
        const browserInfo = parser.getBrowser();
        const osInfo = parser.getOS();
        const deviceType = parser.getDevice().type || 'desktop';
        
        const newDeviceId = ulid();
        const now = new Date();
        
        await db.insert(userDevices).values({
          id: newDeviceId,
          userId,
          fingerprint,
          trusted: false,
          type: deviceType as any,
          browser: `${browserInfo.name} ${browserInfo.version}`.trim(),
          os: `${osInfo.name} ${osInfo.version}`.trim(),
          firstSeenAt: now,
          lastSeenAt: now,
          lastIpAddress: ipAddress,
          sessionCount: 1,
          metadata: JSON.stringify({
            userAgent,
            initialIP: ipAddress
          })
        });
        
        deviceInfo = {
          id: newDeviceId,
          userId,
          fingerprint,
          trusted: false,
          type: deviceType as any,
          browser: `${browserInfo.name} ${browserInfo.version}`.trim(),
          os: `${osInfo.name} ${osInfo.version}`.trim(),
          firstSeenAt: now,
          lastSeenAt: now,
          lastIpAddress: ipAddress,
          sessionCount: 1,
          riskScore: 30, // New devices start with medium risk
          metadata: {
            userAgent,
            initialIP: ipAddress
          }
        };
        
        // Log new device
        await logSecurityEvent(userId, SecurityEventType.DEVICE_NEW, {
          deviceId: newDeviceId,
          fingerprint,
          browser: deviceInfo.browser,
          os: deviceInfo.os,
          type: deviceType,
          ipAddress
        });
      }
      
      // Cache the device info
      await deviceCache.set(`device:${fingerprint}`, deviceInfo, 7200); // 2 hours cache
    }
    
    return deviceInfo;
  } catch (error) {
    logger.error('Device info retrieval error', { userId, fingerprint, error });
    throw error;
  }
}

async function updateDeviceLastSeen(deviceId: string, ipAddress: string): Promise<void> {
  try {
    await db
      .update(userDevices)
      .set({ 
        lastSeenAt: new Date(),
        lastIpAddress: ipAddress
      })
      .where(eq(userDevices.id, deviceId));
  } catch (error) {
    logger.error('Device last seen update error', { deviceId, error });
  }
}

async function checkConcurrentSessions(userId: string, currentSessionId?: string): Promise<void> {
  try {
    const activeSessions = await db
      .select({ id: userSessions.id })
      .from(userSessions)
      .where(and(
        eq(userSessions.userId, userId),
        eq(userSessions.isActive, true),
        gt(userSessions.expiresAt, new Date())
      ));
    
    const maxConcurrentSessions = 5; // Configurable limit
    
    if (activeSessions.length >= maxConcurrentSessions) {
      // Log concurrent session warning
      await logSecurityEvent(userId, SecurityEventType.CONCURRENT_SESSION, {
        activeSessionCount: activeSessions.length,
        maxAllowed: maxConcurrentSessions,
        currentSessionId
      });
      
      // Optionally terminate oldest sessions
      if (activeSessions.length > maxConcurrentSessions) {
        const sessionsToTerminate = activeSessions.slice(0, activeSessions.length - maxConcurrentSessions + 1);
        
        for (const session of sessionsToTerminate) {
          if (session.id !== currentSessionId) {
            await db
              .update(userSessions)
              .set({ isActive: false })
              .where(eq(userSessions.id, session.id));
            
            // Remove from cache
            await sessionCache.del(`session:${session.id}`);
          }
        }
      }
    }
  } catch (error) {
    logger.error('Concurrent session check error', { userId, error });
  }
}

async function assessLoginRisk(
  userId: string, 
  ipAddress: string, 
  userAgent: string, 
  deviceFingerprint: string,
  deviceInfo: DeviceInfo,
  sessionData: SessionData | null
): Promise<RiskAssessment> {
  try {
    // Check cache first
    const cacheKey = `risk:${userId}:${deviceFingerprint}:${ipAddress}`;
    const cachedRisk = await riskCache.get<RiskAssessment>(cacheKey);
    
    if (cachedRisk) {
      return cachedRisk;
    }
    
    let riskScore = 0;
    const factors: string[] = [];
    const recommendations: string[] = [];
    
    // Device trust factor
    if (!deviceInfo.trusted) {
      riskScore += 25;
      factors.push('untrusted_device');
      recommendations.push('Consider marking device as trusted after verification');
    }
    
    // New device factor
    const deviceAge = Date.now() - deviceInfo.firstSeenAt.getTime();
    if (deviceAge < 24 * 60 * 60 * 1000) { // Less than 24 hours
      riskScore += 20;
      factors.push('new_device');
      recommendations.push('Device is new, monitor for suspicious activity');
    }
    
    // IP address change factor
    if (deviceInfo.lastIpAddress && deviceInfo.lastIpAddress !== ipAddress) {
      riskScore += 15;
      factors.push('ip_change');
      recommendations.push('IP address changed from previous session');
    }
    
    // Geographic location factor
    const location = await getLocationFromIP(ipAddress);
    const previousLocation = await getLocationFromIP(deviceInfo.lastIpAddress);
    
    if (location && previousLocation && location !== previousLocation) {
      riskScore += 30;
      factors.push('location_change');
      recommendations.push('Login from new geographic location');
      
      // Log new location
      await logSecurityEvent(userId, SecurityEventType.LOCATION_NEW, {
        newLocation: location,
        previousLocation,
        ipAddress,
        deviceId: deviceInfo.id
      });
    }
    
    // Time-based factors
    const now = new Date();
    const hour = now.getHours();
    
    // Unusual time login (between 2 AM and 6 AM)
    if (hour >= 2 && hour <= 6) {
      riskScore += 10;
      factors.push('unusual_time');
      recommendations.push('Login during unusual hours');
    }
    
    // Failed login attempts
    const recentFailedAttempts = await db
      .select({ count: auditLogs.id })
      .from(auditLogs)
      .where(and(
        eq(auditLogs.userId, userId),
        eq(auditLogs.action, 'login_failed'),
        gt(auditLogs.createdAt, new Date(Date.now() - 60 * 60 * 1000)) // Last hour
      ));
    
    if (recentFailedAttempts.length > 3) {
      riskScore += 25;
      factors.push('recent_failed_attempts');
      recommendations.push('Multiple failed login attempts detected');
    }
    
    // User agent change
    const previousUserAgent = deviceInfo.metadata.userAgent;
    if (previousUserAgent && previousUserAgent !== userAgent) {
      riskScore += 10;
      factors.push('user_agent_change');
      recommendations.push('Browser or device information changed');
    }
    
    // Session-based factors
    if (sessionData?.flags.suspicious) {
      riskScore += 20;
      factors.push('suspicious_session');
      recommendations.push('Session flagged as suspicious');
    }
    
    // Determine risk level
    let level: RiskAssessment['level'];
    if (riskScore >= 80) {
      level = 'critical';
    } else if (riskScore >= 60) {
      level = 'high';
    } else if (riskScore >= 30) {
      level = 'medium';
    } else {
      level = 'low';
    }
    
    // Determine if additional auth is required
    const requiresAdditionalAuth = riskScore >= env.MFA_RISK_THRESHOLD;
    const allowAccess = riskScore < 90; // Block access if risk is too high
    
    const assessment: RiskAssessment = {
      score: Math.min(riskScore, 100),
      level,
      factors,
      requiresAdditionalAuth,
      allowAccess,
      recommendations
    };
    
    // Cache the assessment for 5 minutes
    await riskCache.set(cacheKey, assessment, 300);
    
    // Log high-risk access
    if (level === 'high' || level === 'critical') {
      await logSecurityEvent(userId, SecurityEventType.RISK_HIGH, {
        riskScore: assessment.score,
        riskLevel: level,
        factors,
        deviceId: deviceInfo.id,
        ipAddress,
        userAgent
      });
    }
    
    return assessment;
  } catch (error) {
    logger.error('Risk assessment error', { userId, error });
    
    // Return medium risk on error
    return {
      score: 50,
      level: 'medium',
      factors: ['assessment_error'],
      requiresAdditionalAuth: true,
      allowAccess: true,
      recommendations: ['Risk assessment failed, requiring additional verification']
    };
  }
}

async function getLocationFromIP(ipAddress: string): Promise<string | null> {
  try {
    // This is a placeholder - in production, you'd use a geolocation service
    // like MaxMind GeoIP2, IPinfo, or similar
    if (ipAddress === '127.0.0.1' || ipAddress.startsWith('192.168.') || ipAddress.startsWith('10.')) {
      return 'Local';
    }
    
    // Mock implementation - replace with actual geolocation service
    return 'Unknown';
  } catch (error) {
    logger.error('Geolocation error', { ipAddress, error });
    return null;
  }
}

async function logSecurityEvent(
  userId: string | null, 
  eventType: SecurityEventType, 
  metadata: Record<string, any>
): Promise<void> {
  try {
    if (!env.AUDIT_ENABLED) return;
    
    await db.insert(auditLogs).values({
      id: ulid(),
      userId,
      action: eventType,
      resourceType: 'auth',
      resourceId: userId,
      details: JSON.stringify(metadata),
      ipAddress: metadata.ipAddress || null,
      userAgent: metadata.userAgent || null,
      createdAt: new Date()
    });
    
    // Also log to application logger for immediate visibility
    const logLevel = eventType.includes('failed') || eventType.includes('denied') || eventType.includes('suspicious') ? 'warn' : 'info';
    logger[logLevel](`Security event: ${eventType}`, {
      userId,
      eventType,
      metadata
    });
  } catch (error) {
    logger.error('Security event logging error', { userId, eventType, error });
  }
}

// Enhanced device trust scoring system
class DeviceTrustScorer {
  private trustFactors: Map<string, TrustFactor> = new Map();
  private behaviorPatterns: Map<string, UserBehaviorPattern> = new Map();

  constructor() {
    this.setupTrustFactors();
  }

  private setupTrustFactors(): void {
    this.trustFactors.set('device_age', {
      weight: 0.2,
      calculate: (device: DeviceInfo) => {
        const ageInDays = (Date.now() - device.firstSeenAt.getTime()) / (1000 * 60 * 60 * 24);
        return Math.min(ageInDays / 30, 1); // Max trust after 30 days
      }
    });

    this.trustFactors.set('session_frequency', {
      weight: 0.15,
      calculate: (device: DeviceInfo) => {
        return Math.min(device.sessionCount / 50, 1); // Max trust after 50 sessions
      }
    });

    this.trustFactors.set('location_consistency', {
      weight: 0.25,
      calculate: (device: DeviceInfo, currentLocation?: string) => {
        if (!currentLocation || !device.metadata.commonLocations) return 0.5;
        const commonLocations = device.metadata.commonLocations as string[];
        return commonLocations.includes(currentLocation) ? 1 : 0.3;
      }
    });

    this.trustFactors.set('behavior_consistency', {
      weight: 0.2,
      calculate: (device: DeviceInfo, userId: string) => {
        const pattern = this.behaviorPatterns.get(userId);
        if (!pattern) return 0.5;
        
        // Check if current access matches typical patterns
        const currentHour = new Date().getHours();
        return pattern.typicalAccessHours.includes(currentHour) ? 1 : 0.4;
      }
    });

    this.trustFactors.set('security_events', {
      weight: 0.2,
      calculate: (device: DeviceInfo) => {
        const recentEvents = device.metadata.securityEvents || 0;
        return Math.max(0, 1 - (recentEvents / 10)); // Decrease trust with security events
      }
    });
  }

  async calculateTrustScore(
    device: DeviceInfo, 
    userId: string, 
    context: SecurityContext
  ): Promise<number> {
    let totalScore = 0;
    let totalWeight = 0;

    for (const [factorName, factor] of this.trustFactors) {
      try {
        const score = factor.calculate(device, context.geolocation, userId);
        totalScore += score * factor.weight;
        totalWeight += factor.weight;
        
        logger.debug('Trust factor calculated', {
          factor: factorName,
          score,
          weight: factor.weight,
          userId,
          deviceId: device.id
        });
      } catch (error) {
        logger.warn('Trust factor calculation failed', {
          factor: factorName,
          error: error instanceof Error ? error.message : 'Unknown',
          userId,
          deviceId: device.id
        });
      }
    }

    const finalScore = totalWeight > 0 ? totalScore / totalWeight : 0.5;
    
    // Update device trust score
    await this.updateDeviceTrustScore(device.id, finalScore);
    
    return finalScore;
  }

  async updateDeviceTrustScore(deviceId: string, score: number): Promise<void> {
    try {
      await deviceCache.set(`trust_score:${deviceId}`, score, 3600); // Cache for 1 hour
    } catch (error) {
      logger.error('Failed to update device trust score', { deviceId, score, error });
    }
  }

  async updateBehaviorPattern(userId: string, activity: UserActivity): Promise<void> {
    const pattern = this.behaviorPatterns.get(userId) || {
      typicalAccessHours: [],
      commonLocations: [],
      averageSessionDuration: 0,
      commonUserAgents: [],
      lastUpdated: new Date()
    };

    // Update typical access hours
    const currentHour = new Date().getHours();
    if (!pattern.typicalAccessHours.includes(currentHour)) {
      pattern.typicalAccessHours.push(currentHour);
      // Keep only the most common hours (max 12)
      if (pattern.typicalAccessHours.length > 12) {
        pattern.typicalAccessHours = pattern.typicalAccessHours.slice(-12);
      }
    }

    // Update common locations
    if (activity.location && !pattern.commonLocations.includes(activity.location)) {
      pattern.commonLocations.push(activity.location);
      // Keep only the most common locations (max 5)
      if (pattern.commonLocations.length > 5) {
        pattern.commonLocations = pattern.commonLocations.slice(-5);
      }
    }

    pattern.lastUpdated = new Date();
    this.behaviorPatterns.set(userId, pattern);

    // Persist to cache
    try {
      await authCache.set(`behavior_pattern:${userId}`, pattern, 7 * 24 * 3600); // 7 days
    } catch (error) {
      logger.error('Failed to update behavior pattern', { userId, error });
    }
  }
}

// Adaptive security policy engine
class AdaptiveSecurityEngine {
  private securityPolicies: Map<string, SecurityPolicy> = new Map();
  private riskThresholds: RiskThresholds;

  constructor() {
    this.setupDefaultPolicies();
    this.riskThresholds = {
      low: 0.2,
      medium: 0.5,
      high: 0.7,
      critical: 0.9
    };
  }

  private setupDefaultPolicies(): void {
    // High-value operations require higher security
    this.securityPolicies.set('admin_operations', {
      maxRiskLevel: 'medium',
      requireMfa: true,
      requireTrustedDevice: true,
      maxSessionAge: 2 * 60 * 60, // 2 hours
      allowedLocations: [], // Empty means all locations allowed
      blockSuspiciousActivity: true
    });

    // Financial operations
    this.securityPolicies.set('financial_operations', {
      maxRiskLevel: 'low',
      requireMfa: true,
      requireTrustedDevice: true,
      maxSessionAge: 1 * 60 * 60, // 1 hour
      allowedLocations: [],
      blockSuspiciousActivity: true
    });

    // Standard user operations
    this.securityPolicies.set('user_operations', {
      maxRiskLevel: 'high',
      requireMfa: false,
      requireTrustedDevice: false,
      maxSessionAge: 24 * 60 * 60, // 24 hours
      allowedLocations: [],
      blockSuspiciousActivity: false
    });

    // Public operations
    this.securityPolicies.set('public_operations', {
      maxRiskLevel: 'critical',
      requireMfa: false,
      requireTrustedDevice: false,
      maxSessionAge: 30 * 24 * 60 * 60, // 30 days
      allowedLocations: [],
      blockSuspiciousActivity: false
    });
  }

  async evaluateSecurityPolicy(
    operation: string,
    riskAssessment: RiskAssessment,
    sessionData: SessionData,
    deviceInfo: DeviceInfo
  ): Promise<SecurityPolicyResult> {
    const policy = this.getApplicablePolicy(operation);
    const result: SecurityPolicyResult = {
      allowed: true,
      requiresStepUp: false,
      requiredActions: [],
      riskMitigation: []
    };

    // Check risk level
    if (this.getRiskScore(riskAssessment.level) > this.getRiskScore(policy.maxRiskLevel)) {
      result.allowed = false;
      result.requiredActions.push('reduce_risk');
      result.riskMitigation.push('Risk level too high for this operation');
    }

    // Check MFA requirement
    if (policy.requireMfa && !sessionData.metadata.mfaVerified) {
      result.requiresStepUp = true;
      result.requiredActions.push('verify_mfa');
    }

    // Check trusted device requirement
    if (policy.requireTrustedDevice && !deviceInfo.trusted) {
      result.requiresStepUp = true;
      result.requiredActions.push('verify_device');
    }

    // Check session age
    const sessionAge = Date.now() - sessionData.createdAt.getTime();
    if (sessionAge > policy.maxSessionAge * 1000) {
      result.requiresStepUp = true;
      result.requiredActions.push('refresh_session');
    }

    // Check location restrictions
    if (policy.allowedLocations.length > 0) {
      const currentLocation = sessionData.metadata.location;
      if (!currentLocation || !policy.allowedLocations.includes(currentLocation)) {
        result.allowed = false;
        result.requiredActions.push('verify_location');
        result.riskMitigation.push('Access from unauthorized location');
      }
    }

    // Check for suspicious activity
    if (policy.blockSuspiciousActivity && sessionData.flags.suspicious) {
      result.allowed = false;
      result.requiredActions.push('verify_identity');
      result.riskMitigation.push('Suspicious activity detected');
    }

    return result;
  }

  private getApplicablePolicy(operation: string): SecurityPolicy {
    // Determine policy based on operation type
    if (operation.includes('admin') || operation.includes('delete') || operation.includes('manage')) {
      return this.securityPolicies.get('admin_operations')!;
    }
    
    if (operation.includes('payment') || operation.includes('financial') || operation.includes('billing')) {
      return this.securityPolicies.get('financial_operations')!;
    }
    
    if (operation.includes('profile') || operation.includes('settings') || operation.includes('password')) {
      return this.securityPolicies.get('user_operations')!;
    }
    
    return this.securityPolicies.get('public_operations')!;
  }

  private getRiskScore(level: string): number {
    switch (level) {
      case 'low': return 0.2;
      case 'medium': return 0.5;
      case 'high': return 0.7;
      case 'critical': return 0.9;
      default: return 1.0;
    }
  }
}

// Session analytics and monitoring
class SessionAnalytics {
  private sessionMetrics: Map<string, SessionMetrics> = new Map();
  private anomalyDetectors: AnomalyDetector[] = [];

  constructor() {
    this.setupAnomalyDetectors();
    this.startMetricsCollection();
  }

  private setupAnomalyDetectors(): void {
    // Rapid location changes
    this.anomalyDetectors.push({
      name: 'rapid_location_change',
      detect: (session: SessionData, previousSessions: SessionData[]) => {
        if (previousSessions.length === 0) return false;
        
        const lastSession = previousSessions[0];
        const timeDiff = session.createdAt.getTime() - lastSession.lastActivityAt.getTime();
        const locationChanged = session.metadata.location !== lastSession.metadata.location;
        
        // Flag if location changed within 1 hour (impossible travel)
        return locationChanged && timeDiff < 60 * 60 * 1000;
      },
      severity: 'high'
    });

    // Unusual access patterns
    this.anomalyDetectors.push({
      name: 'unusual_access_time',
      detect: (session: SessionData, previousSessions: SessionData[]) => {
        if (previousSessions.length < 5) return false;
        
        const currentHour = session.createdAt.getHours();
        const typicalHours = previousSessions.map(s => s.createdAt.getHours());
        const hourCounts = typicalHours.reduce((acc, hour) => {
          acc[hour] = (acc[hour] || 0) + 1;
          return acc;
        }, {} as Record<number, number>);
        
        // Flag if current hour is rarely used (less than 10% of sessions)
        const totalSessions = previousSessions.length;
        const currentHourCount = hourCounts[currentHour] || 0;
        return (currentHourCount / totalSessions) < 0.1;
      },
      severity: 'medium'
    });

    // Multiple concurrent sessions
    this.anomalyDetectors.push({
      name: 'excessive_concurrent_sessions',
      detect: (session: SessionData, previousSessions: SessionData[]) => {
        const now = Date.now();
        const activeSessions = previousSessions.filter(s => 
          s.isActive && (now - s.lastActivityAt.getTime()) < 30 * 60 * 1000 // Active within 30 minutes
        );
        
        return activeSessions.length > 5; // More than 5 concurrent sessions
      },
      severity: 'medium'
    });
  }

  async analyzeSession(
    sessionData: SessionData,
    userId: string
  ): Promise<SessionAnalysisResult> {
    const result: SessionAnalysisResult = {
      anomalies: [],
      riskFactors: [],
      recommendations: []
    };

    try {
      // Get previous sessions for comparison
      const previousSessions = await this.getPreviousSessions(userId, 50);
      
      // Run anomaly detection
      for (const detector of this.anomalyDetectors) {
        try {
          if (detector.detect(sessionData, previousSessions)) {
            result.anomalies.push({
              type: detector.name,
              severity: detector.severity,
              description: this.getAnomalyDescription(detector.name),
              timestamp: new Date()
            });
          }
        } catch (error) {
          logger.warn('Anomaly detector failed', {
            detector: detector.name,
            error: error instanceof Error ? error.message : 'Unknown',
            userId
          });
        }
      }

      // Analyze risk factors
      result.riskFactors = this.analyzeRiskFactors(sessionData, previousSessions);
      
      // Generate recommendations
      result.recommendations = this.generateRecommendations(result.anomalies, result.riskFactors);
      
      // Update session metrics
      await this.updateSessionMetrics(userId, sessionData, result);
      
    } catch (error) {
      logger.error('Session analysis failed', {
        error: error instanceof Error ? error.message : 'Unknown',
        userId,
        sessionId: sessionData.id
      });
    }

    return result;
  }

  private async getPreviousSessions(userId: string, limit: number): Promise<SessionData[]> {
    try {
      // This would typically query the database for previous sessions
      // For now, return empty array as placeholder
      return [];
    } catch (error) {
      logger.error('Failed to get previous sessions', { userId, error });
      return [];
    }
  }

  private analyzeRiskFactors(current: SessionData, previous: SessionData[]): RiskFactor[] {
    const factors: RiskFactor[] = [];

    // New device
    if (current.flags.newDevice) {
      factors.push({
        type: 'new_device',
        severity: 'medium',
        description: 'Login from a new device',
        impact: 0.3
      });
    }

    // New location
    if (current.flags.newLocation) {
      factors.push({
        type: 'new_location',
        severity: 'medium',
        description: 'Login from a new location',
        impact: 0.2
      });
    }

    // High risk score
    if (current.riskScore > 0.7) {
      factors.push({
        type: 'high_risk_score',
        severity: 'high',
        description: 'Overall risk score is elevated',
        impact: 0.4
      });
    }

    return factors;
  }

  private generateRecommendations(
    anomalies: SessionAnomaly[],
    riskFactors: RiskFactor[]
  ): string[] {
    const recommendations: string[] = [];

    if (anomalies.some(a => a.type === 'rapid_location_change')) {
      recommendations.push('Verify user identity due to impossible travel detected');
    }

    if (anomalies.some(a => a.type === 'unusual_access_time')) {
      recommendations.push('Monitor session closely due to unusual access time');
    }

    if (riskFactors.some(r => r.type === 'new_device')) {
      recommendations.push('Require additional verification for new device');
    }

    if (riskFactors.some(r => r.severity === 'high')) {
      recommendations.push('Consider requiring MFA for this session');
    }

    return recommendations;
  }

  private getAnomalyDescription(type: string): string {
    const descriptions: Record<string, string> = {
      rapid_location_change: 'User location changed too quickly (impossible travel)',
      unusual_access_time: 'Access at unusual time compared to historical pattern',
      excessive_concurrent_sessions: 'Too many concurrent active sessions'
    };
    
    return descriptions[type] || 'Unknown anomaly type';
  }

  private async updateSessionMetrics(
    userId: string,
    session: SessionData,
    analysis: SessionAnalysisResult
  ): Promise<void> {
    try {
      const metrics = this.sessionMetrics.get(userId) || {
        totalSessions: 0,
        averageSessionDuration: 0,
        anomalyCount: 0,
        lastAnalysis: new Date(),
        riskTrend: 'stable'
      };

      metrics.totalSessions++;
      metrics.anomalyCount += analysis.anomalies.length;
      metrics.lastAnalysis = new Date();
      
      // Update risk trend
      if (analysis.anomalies.length > 2 || analysis.riskFactors.some(r => r.severity === 'high')) {
        metrics.riskTrend = 'increasing';
      } else if (analysis.anomalies.length === 0 && analysis.riskFactors.length === 0) {
        metrics.riskTrend = 'decreasing';
      }

      this.sessionMetrics.set(userId, metrics);
      
      // Cache metrics
      await authCache.set(`session_metrics:${userId}`, metrics, 24 * 3600); // 24 hours
      
    } catch (error) {
      logger.error('Failed to update session metrics', { userId, error });
    }
  }

  private startMetricsCollection(): void {
    // Collect and aggregate session metrics every hour
    setInterval(async () => {
      try {
        await this.aggregateMetrics();
      } catch (error) {
        logger.error('Metrics aggregation failed', { error });
      }
    }, 60 * 60 * 1000); // Every hour
  }

  private async aggregateMetrics(): Promise<void> {
    // This would typically aggregate metrics to a time-series database
    // For monitoring and alerting purposes
    logger.info('Session metrics aggregated', {
      activeUsers: this.sessionMetrics.size,
      timestamp: new Date().toISOString()
    });
  }
}

// Enhanced interfaces
interface TrustFactor {
  weight: number;
  calculate: (device: DeviceInfo, location?: string, userId?: string) => number;
}

interface UserBehaviorPattern {
  typicalAccessHours: number[];
  commonLocations: string[];
  averageSessionDuration: number;
  commonUserAgents: string[];
  lastUpdated: Date;
}

interface UserActivity {
  location?: string;
  userAgent: string;
  timestamp: Date;
  action: string;
}

interface SecurityPolicy {
  maxRiskLevel: 'low' | 'medium' | 'high' | 'critical';
  requireMfa: boolean;
  requireTrustedDevice: boolean;
  maxSessionAge: number; // in seconds
  allowedLocations: string[];
  blockSuspiciousActivity: boolean;
}

interface SecurityPolicyResult {
  allowed: boolean;
  requiresStepUp: boolean;
  requiredActions: string[];
  riskMitigation: string[];
}

interface RiskThresholds {
  low: number;
  medium: number;
  high: number;
  critical: number;
}

interface AnomalyDetector {
  name: string;
  detect: (session: SessionData, previousSessions: SessionData[]) => boolean;
  severity: 'low' | 'medium' | 'high';
}

interface SessionAnalysisResult {
  anomalies: SessionAnomaly[];
  riskFactors: RiskFactor[];
  recommendations: string[];
}

interface SessionAnomaly {
  type: string;
  severity: 'low' | 'medium' | 'high';
  description: string;
  timestamp: Date;
}

interface RiskFactor {
  type: string;
  severity: 'low' | 'medium' | 'high';
  description: string;
  impact: number; // 0-1 scale
}

interface SessionMetrics {
  totalSessions: number;
  averageSessionDuration: number;
  anomalyCount: number;
  lastAnalysis: Date;
  riskTrend: 'increasing' | 'stable' | 'decreasing';
}

interface SecurityContext {
  ipAddress: string;
  userAgent: string;
  deviceFingerprint: string;
  geolocation?: string;
  requiresStepUp?: boolean;
}

// Initialize enhanced security components
const deviceTrustScorer = new DeviceTrustScorer();
const adaptiveSecurityEngine = new AdaptiveSecurityEngine();
const sessionAnalytics = new SessionAnalytics(); 