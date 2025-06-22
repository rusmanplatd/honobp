import type { Context, Next } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { db } from '../db/index';
import { extractToken, verifyToken, verifyJWT } from '../utils/jwt';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';
import * as permissionService from '../services/permission.service';
import { UserService } from '../services/user.service';
import { env } from '../config/env';
import { logger } from '../utils/observability';
import { getTenantId } from '../utils/tenantUtils';
import { getCachedUserPermissions } from '../utils/permissionCache';

const userService = new UserService();

// Define a custom user type for the context
export interface AuthUser {
  id: number;
  email: string;
  tenantId: number | null;
  roles: string[];
}

// Extend the Hono types to include our custom properties
declare module 'hono' {
  interface ContextVariableMap {
    user: AuthUser;
    token: string;
    tokenExpiration?: number;
    tokenNearExpiry?: boolean;
    permissions?: string[];
  }
}

/**
 * Authentication middleware
 * Verifies JWT token and sets user in context
 */
export const authMiddleware = async (c: Context, next: Next) => {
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
    
    // Verify token
    const payload = await verifyJWT(token);
    
    if (!payload || !payload.sub) {
      throw new HTTPException(401, { message: 'Invalid token' });
    }
    
    // Check if token is for the correct tenant
    const tenantId = getTenantId(c);
    
    if (tenantId && payload.tenantId && payload.tenantId !== tenantId) {
      throw new HTTPException(403, { message: 'Token not valid for this tenant' });
    }
    
    // Set user in context
    c.set('user', {
      id: parseInt(payload.sub),
      email: payload.email || '',
      tenantId: payload.tenantId ? parseInt(String(payload.tenantId)) : null,
      roles: payload.roles || [],
    });
    
    // Set token in context
    c.set('token', token);
    
    // Set token expiration in context
    if (payload.exp) {
      c.set('tokenExpiration', payload.exp);
      
      // Check if token is about to expire (less than 5 minutes)
      const now = Math.floor(Date.now() / 1000);
      const fiveMinutes = 5 * 60;
      
      if (payload.exp - now < fiveMinutes) {
        c.set('tokenNearExpiry', true);
        
        // Add header to indicate token is near expiry
        c.header('X-Token-Expiring-Soon', 'true');
      }
    }
    
    // Preload permissions if available
    try {
      const userId = parseInt(payload.sub);
      const userTenantId = payload.tenantId ? parseInt(String(payload.tenantId)) : undefined;
      const permissions = await getCachedUserPermissions(userId, userTenantId);
      
      if (permissions) {
        c.set('permissions', permissions);
      }
    } catch (error) {
      // Log but continue - permissions will be loaded on demand if needed
      logger.warn('Failed to preload permissions', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: payload.sub,
        tenantId: payload.tenantId
      });
    }
    
    await next();
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    logger.error('Authentication error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    
    throw new HTTPException(401, { message: 'Authentication failed' });
  }
};

/**
 * Optional authentication middleware
 * Like authMiddleware but doesn't throw if no token is provided
 */
export const optionalAuthMiddleware = async (c: Context, next: Next) => {
  try {
    // Get authorization header
    const authHeader = c.req.header('authorization');
    
    // Skip if no auth header
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }
    
    // Extract token
    const token = authHeader.slice(7);
    
    if (!token) {
      return next();
    }
    
    // Verify token
    const payload = await verifyJWT(token);
    
    if (!payload || !payload.sub) {
      return next();
    }
    
    // Set user in context
    c.set('user', {
      id: parseInt(payload.sub),
      email: payload.email || '',
      tenantId: payload.tenantId ? parseInt(String(payload.tenantId)) : null,
      roles: payload.roles || [],
    });
    
    // Set token in context
    c.set('token', token);
    
    // Preload permissions if available
    try {
      const userId = parseInt(payload.sub);
      const userTenantId = payload.tenantId ? parseInt(String(payload.tenantId)) : undefined;
      const permissions = await getCachedUserPermissions(userId, userTenantId);
      
      if (permissions) {
        c.set('permissions', permissions);
      }
    } catch (error) {
      // Ignore errors in optional auth
    }
    
    await next();
  } catch (error) {
    // In optional auth, just continue without authentication
    await next();
  }
};

/**
 * Refresh token middleware
 * Handles refresh token requests
 */
export const refreshTokenMiddleware = async (c: Context, next: Next) => {
  // Implementation depends on your refresh token strategy
  // This is a placeholder for the refresh token middleware
  await next();
};

// Permission middleware factory
export function hasPermission(permissionName: string) {
  return async (c: Context, next: Next) => {
    try {
      const user = c.get('user');
      if (!user) {
        throw new HTTPException(401, { message: 'Authentication required' });
      }

      // Check if user has the permission
      const hasRequiredPermission = await permissionService.hasPermission(user.id, permissionName);

      if (!hasRequiredPermission) {
        throw new HTTPException(403, { message: 'Insufficient permissions' });
      }

      await next();
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      throw new HTTPException(403, { message: 'Permission check failed' });
    }
  };
}

// Multiple permissions middleware factory (any)
export function hasAnyPermission(permissionNames: string[]) {
  return async (c: Context, next: Next) => {
    try {
      const user = c.get('user');
      if (!user) {
        throw new HTTPException(401, { message: 'Authentication required' });
      }

      // Check if user has any of the permissions
      const hasAnyRequiredPermission = await permissionService.hasAnyPermission(user.id, permissionNames);

      if (!hasAnyRequiredPermission) {
        throw new HTTPException(403, { message: 'Insufficient permissions' });
      }

      await next();
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      throw new HTTPException(403, { message: 'Permission check failed' });
    }
  };
}

// Multiple permissions middleware factory (all)
export function hasAllPermissions(permissionNames: string[]) {
  return async (c: Context, next: Next) => {
    try {
      const user = c.get('user');
      if (!user) {
        throw new HTTPException(401, { message: 'Authentication required' });
      }

      // Check if user has all of the permissions
      const hasAllRequiredPermissions = await permissionService.hasAllPermissions(user.id, permissionNames);

      if (!hasAllRequiredPermissions) {
        throw new HTTPException(403, { message: 'Insufficient permissions' });
      }

      await next();
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      throw new HTTPException(403, { message: 'Permission check failed' });
    }
  };
}

// Role middleware factory
export function hasRole(roleName: string) {
  return async (c: Context, next: Next) => {
    try {
      const user = c.get('user');
      if (!user) {
        throw new HTTPException(401, { message: 'Authentication required' });
      }

      // Check if user has the role
      const hasRequiredRole = await permissionService.hasRole(user.id, roleName);

      if (!hasRequiredRole) {
        throw new HTTPException(403, { message: `Requires ${roleName} role` });
      }

      await next();
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      throw new HTTPException(403, { message: 'Role check failed' });
    }
  };
}

// Multiple roles middleware factory
export function hasAnyRole(roleNames: string[]) {
  return async (c: Context, next: Next) => {
    try {
      const user = c.get('user');
      if (!user) {
        throw new HTTPException(401, { message: 'Authentication required' });
      }

      // Check if user has any of the roles
      const hasAnyRequiredRole = await permissionService.hasAnyRole(user.id, roleNames);

      if (!hasAnyRequiredRole) {
        throw new HTTPException(403, { message: `Requires one of these roles: ${roleNames.join(', ')}` });
      }

      await next();
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      throw new HTTPException(403, { message: 'Role check failed' });
    }
  };
}

/**
 * Alias for authMiddleware for backward compatibility
 */
export const authenticate = authMiddleware; 