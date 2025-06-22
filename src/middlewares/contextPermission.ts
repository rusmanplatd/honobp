import type { Context, Next } from 'hono';
import { HTTPException } from 'hono/http-exception';
import * as permissionService from '../services/permission.service';
import { logger } from '../utils/observability';

/**
 * Middleware to check if a user has a specific permission with context
 * 
 * This middleware evaluates conditional permissions based on the request context
 */
export const contextPermissionMiddleware = (
  permission: string,
  getContextFn?: (c: Context) => Record<string, any>
) => {
  return async (c: Context, next: Next) => {
    try {
      const userId = c.get('userId');
      const tenantId = c.get('tenantId');
      
      if (!userId) {
        throw new HTTPException(401, { message: 'Unauthorized' });
      }
      
      // First check if user has direct permission
      const hasDirectPermission = await permissionService.userHasPermission(userId, permission, tenantId);
      
      if (hasDirectPermission) {
        await next();
        return;
      }
      
      // If no direct permission, check for conditional permission
      // Build context from the request
      const context = getContextFn ? getContextFn(c) : buildDefaultContext(c);
      
      const hasConditionalPermission = await permissionService.userHasConditionalPermission(
        userId, 
        permission, 
        context, 
        tenantId
      );
      
      if (hasConditionalPermission) {
        await next();
        return;
      }
      
      throw new HTTPException(403, { message: `Permission denied: ${permission} required` });
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      logger.error('Context permission middleware error:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        permission,
        userId: c.get('userId')
      });
      throw new HTTPException(500, { message: 'Internal server error' });
    }
  };
};

/**
 * Build default context from request
 */
function buildDefaultContext(c: Context): Record<string, any> {
  const context: Record<string, any> = {};
  
  // Add request method
  context["method"] = c.req.method;
  
  // Add request path
  context["path"] = c.req.path;
  
  // Add query parameters
  const url = new URL(c.req.url);
  const queryParams: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    queryParams[key] = value;
  });
  context["query"] = queryParams;
  
  // Add path parameters
  context["params"] = {};
  for (const [key, value] of Object.entries(c.req.param())) {
    context["params"][key] = value;
  }
  
  // Add user ID
  context["userId"] = c.get('userId');
  
  // Add tenant ID if available
  const tenantId = c.get('tenantId');
  if (tenantId) {
    context["tenantId"] = tenantId;
  }
  
  // Add request headers (selected ones only for security)
  context["headers"] = {
    contentType: c.req.header('content-type'),
    accept: c.req.header('accept'),
    userAgent: c.req.header('user-agent'),
  };
  
  // Add timestamp
  context["timestamp"] = Date.now();
  
  return context;
}

/**
 * Middleware to check if a user has any of the specified permissions with context
 */
export const anyContextPermissionMiddleware = (
  permissions: string[],
  getContextFn?: (c: Context) => Record<string, any>
) => {
  return async (c: Context, next: Next) => {
    try {
      const userId = c.get('userId');
      const tenantId = c.get('tenantId');
      
      if (!userId) {
        throw new HTTPException(401, { message: 'Unauthorized' });
      }
      
      // First check if user has any direct permission
      const hasAnyDirectPermission = await permissionService.userHasAnyPermission(userId, permissions, tenantId);
      
      if (hasAnyDirectPermission) {
        await next();
        return;
      }
      
      // If no direct permission, check for conditional permissions
      // Build context from the request
      const context = getContextFn ? getContextFn(c) : buildDefaultContext(c);
      
      // Check each permission
      for (const permission of permissions) {
        const hasConditionalPermission = await permissionService.userHasConditionalPermission(
          userId, 
          permission, 
          context, 
          tenantId
        );
        
        if (hasConditionalPermission) {
          await next();
          return;
        }
      }
      
      throw new HTTPException(403, { message: `Permission denied: One of [${permissions.join(', ')}] required` });
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      logger.error('Context permission middleware error:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        permissions,
        userId: c.get('userId')
      });
      throw new HTTPException(500, { message: 'Internal server error' });
    }
  };
};

/**
 * Middleware to check if a user has all of the specified permissions with context
 */
export const allContextPermissionsMiddleware = (
  permissions: string[],
  getContextFn?: (c: Context) => Record<string, any>
) => {
  return async (c: Context, next: Next) => {
    try {
      const userId = c.get('userId');
      const tenantId = c.get('tenantId');
      
      if (!userId) {
        throw new HTTPException(401, { message: 'Unauthorized' });
      }
      
      // Build context from the request (we'll need it for any conditional checks)
      const context = getContextFn ? getContextFn(c) : buildDefaultContext(c);
      
      // Check each permission - can be either direct or conditional
      for (const permission of permissions) {
        // First check direct permission
        const hasDirectPermission = await permissionService.userHasPermission(userId, permission, tenantId);
        
        if (hasDirectPermission) {
          continue; // This permission is satisfied, check next one
        }
        
        // If no direct permission, check conditional permission
        const hasConditionalPermission = await permissionService.userHasConditionalPermission(
          userId, 
          permission, 
          context, 
          tenantId
        );
        
        if (!hasConditionalPermission) {
          // Neither direct nor conditional permission found
          throw new HTTPException(403, { message: `Permission denied: ${permission} required` });
        }
      }
      
      // All permissions satisfied
      await next();
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      logger.error('Context permission middleware error:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        permissions,
        userId: c.get('userId')
      });
      throw new HTTPException(500, { message: 'Internal server error' });
    }
  };
}; 