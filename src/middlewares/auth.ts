import type { Context, Next } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { db } from '../db/index';
import { extractToken, verifyToken, verifyJWT } from '../utils/jwt';
import { users, userTenants } from '../db/schema';
import { eq, and } from 'drizzle-orm';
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
  tenantIds: number[];
  primaryTenantId: number | null;
  currentTenantId: number | null;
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
    
    const userId = parseInt(payload.sub);
    
    // Get user's tenant IDs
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
      throw new HTTPException(403, { message: 'User does not have access to this tenant' });
    }
    
    // Set user in context
    c.set('user', {
      id: userId,
      email: payload.email || '',
      tenantIds,
      primaryTenantId,
      currentTenantId: tenantId || null,
      roles: payload.roles || [],
    });
    
    // Set token in context
    c.set('token', token);
    
    // Preload permissions if available
    try {
      const permissions = await getCachedUserPermissions(userId, tenantId);
      
      if (permissions) {
        c.set('permissions', permissions);
      }
    } catch (error) {
      logger.error('Error preloading permissions', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
    }
    
    // Check if token is near expiry
    if (payload.exp) {
      const now = Math.floor(Date.now() / 1000);
      const timeLeft = payload.exp - now;
      const refreshThreshold = 300; // 5 minutes
      
      if (timeLeft < refreshThreshold) {
        c.set('tokenNearExpiry', true);
        c.set('tokenExpiration', payload.exp);
      }
    }
    
    await next();
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    logger.error('Authentication error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      path: c.req.path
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
    
    const userId = parseInt(payload.sub);
    
    // Get user's tenant IDs
    const userTenantsList = await db
      .select({ tenantId: userTenants.tenantId, isPrimary: userTenants.isPrimary })
      .from(userTenants)
      .where(eq(userTenants.userId, userId));
    
    const tenantIds = userTenantsList.map(ut => ut.tenantId);
    const primaryTenantId = userTenantsList.find(ut => ut.isPrimary)?.tenantId || null;
    
    // Get tenant ID from context
    const tenantId = getTenantId(c);
    
    // Set user in context
    c.set('user', {
      id: userId,
      email: payload.email || '',
      tenantIds,
      primaryTenantId,
      currentTenantId: tenantId || null,
      roles: payload.roles || [],
    });
    
    // Set token in context
    c.set('token', token);
    
    // Preload permissions if available
    try {
      const permissions = await getCachedUserPermissions(userId, tenantId);
      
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

/**
 * Admin only middleware
 * Verifies the user has admin permissions
 */
export const adminOnly = async (c: Context, next: Next) => {
  try {
    const user = c.get('user');
    
    if (!user) {
      throw new HTTPException(401, { message: 'Authentication required' });
    }
    
    // Check if user has admin role
    let isAdmin = false;
    
    // Check for admin role
    if (user.roles.includes('admin')) {
      isAdmin = true;
    } else {
      // Check for admin permissions
      const permissions = c.get('permissions') || [];
      isAdmin = permissions.includes('admin.access');
      
      // If permissions not loaded in context, check directly
      if (!isAdmin && !permissions.length) {
        isAdmin = await permissionService.hasPermission(user.id, 'admin.access');
      }
    }
    
    if (!isAdmin) {
      throw new HTTPException(403, { message: 'Admin access required' });
    }
    
    await next();
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    logger.error('Admin authorization error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      path: c.req.path
    });
    
    throw new HTTPException(403, { message: 'Admin access required' });
  }
}; 