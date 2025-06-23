/**
 * RBAC Middleware
 * 
 * Provides advanced role-based access control with audit logging,
 * conditional permissions, and security monitoring.
 */

import type { Context, Next } from 'hono';
import { HTTPException } from 'hono/http-exception';
import * as permissionService from '../services/permission.service';
import { logger } from '../utils/observability';
import { db } from '../db';
import { userRoles, rolePermissions, permissions, conditionalPermissions } from '../db/schema';
import { eq, and, sql } from 'drizzle-orm';

export interface PermissionContext {
  userId: string;
  tenantId?: string;
  resource?: string;
  action?: string;
  conditions?: Record<string, any>;
}

export interface AuditLog {
  userId: string;
  tenantId?: string;
  action: string;
  resource: string;
  permission: string;
  granted: boolean;
  timestamp: Date;
  ipAddress?: string;
  userAgent?: string;
  conditions?: Record<string, any>;
}

/**
 * Enhanced permission middleware with audit logging
 */
export const enhancedPermissionMiddleware = (
  permission: string,
  options: {
    resource?: string;
    auditLog?: boolean;
    conditions?: (ctx: Context) => Record<string, any>;
  } = {}
) => {
  return async (c: Context, next: Next) => {
    const startTime = Date.now();
    
    try {
      const userId = c.get('userId');
      const tenantId = c.get('tenantId');
      
      if (!userId) {
        throw new HTTPException(401, { message: 'Unauthorized' });
      }

      const context: PermissionContext = {
        userId,
        tenantId,
        resource: options.resource,
        action: permission,
        conditions: options.conditions ? options.conditions(c) : undefined
      };

      // Check permission with enhanced logic
      const hasPermission = await checkEnhancedPermission(context, permission);
      
      // Audit logging if enabled
      if (options.auditLog !== false) {
        await logPermissionCheck({
          userId,
          tenantId,
          action: permission,
          resource: options.resource || 'unknown',
          permission,
          granted: hasPermission,
          timestamp: new Date(),
          ipAddress: c.req.header('x-forwarded-for') || c.req.header('x-real-ip'),
          userAgent: c.req.header('user-agent'),
          conditions: context.conditions
        });
      }

      if (!hasPermission) {
        throw new HTTPException(403, { 
          message: `Permission denied: ${permission} required`
        });
      }

      // Add performance tracking
      const duration = Date.now() - startTime;
      if (duration > 1000) {
        logger.warn('Slow permission check detected', {
          permission,
          userId,
          tenantId,
          duration
        });
      }

      await next();
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      logger.error('Enhanced permission middleware error:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        permission,
        userId: c.get('userId')
      });
      throw new HTTPException(500, { message: 'Internal server error' });
    }
  };
};

/**
 * Check permission with conditional logic and inheritance
 */
async function checkEnhancedPermission(
  context: PermissionContext,
  permissionName: string
): Promise<boolean> {
  try {
    // First check basic permission
    const hasBasicPermission = await permissionService.userHasPermission(
      context.userId,
      permissionName,
      context.tenantId
    );

    if (!hasBasicPermission) {
      return false;
    }

    // Check conditional permissions if conditions are provided
    if (context.conditions) {
      const hasConditionalPermission = await checkConditionalPermissions(
        context.userId,
        permissionName,
        context.conditions,
        context.tenantId
      );
      
      if (!hasConditionalPermission) {
        return false;
      }
    }

    return true;
  } catch (error) {
    logger.error('Error in enhanced permission check:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      context
    });
    return false;
  }
}

/**
 * Check conditional permissions based on context
 */
async function checkConditionalPermissions(
  userId: string,
  permissionName: string,
  conditions: Record<string, any>,
  tenantId?: string
): Promise<boolean> {
  try {
    // Get user's roles
    const userRolesList = await db
      .select({ roleId: userRoles.roleId })
      .from(userRoles)
      .where(
        and(
          eq(userRoles.userId, userId),
          tenantId ? eq(userRoles.tenantId, tenantId) : undefined
        )
      );

    const roleIds = userRolesList.map(ur => ur.roleId);
    
    if (roleIds.length === 0) {
      return true; // No conditional restrictions
    }

    // Get conditional permissions for the user's roles
    const conditionalPermissionsList = await db
      .select()
      .from(conditionalPermissions)
      .innerJoin(permissions, eq(conditionalPermissions.permissionId, permissions.id))
      .where(
        and(
          eq(permissions.name, permissionName),
          sql`${conditionalPermissions.roleId} = ANY(${roleIds})`,
          eq(conditionalPermissions.active, true)
        )
      );

    // If no conditional permissions found, allow access
    if (conditionalPermissionsList.length === 0) {
      return true;
    }

    // Evaluate each conditional permission
    for (const condPerm of conditionalPermissionsList) {
      const condition = condPerm.conditional_permissions.condition;
      
      if (evaluateCondition(condition, conditions)) {
        return true;
      }
    }

    return false;
  } catch (error) {
    logger.error('Error checking conditional permissions:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId,
      permissionName,
      conditions
    });
    return false;
  }
}

/**
 * Evaluate a condition against provided context
 */
function evaluateCondition(
  condition: any,
  context: Record<string, any>
): boolean {
  try {
    if (!condition || typeof condition !== 'object') {
      return true;
    }

    const { type, field, operator, value, conditions: subConditions } = condition;

    switch (type) {
      case 'simple':
        return evaluateSimpleCondition(field, operator, value, context);
      
      case 'and':
        return subConditions?.every((cond: any) => evaluateCondition(cond, context)) ?? true;
      
      case 'or':
        return subConditions?.some((cond: any) => evaluateCondition(cond, context)) ?? true;
      
      case 'not':
        return !evaluateCondition(subConditions?.[0], context);
      
      default:
        logger.warn('Unknown condition type:', { type, condition });
        return true;
    }
  } catch (error) {
    logger.error('Error evaluating condition:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      condition,
      context
    });
    return false;
  }
}

/**
 * Evaluate a simple condition
 */
function evaluateSimpleCondition(
  field: string,
  operator: string,
  expectedValue: any,
  context: Record<string, any>
): boolean {
  const actualValue = context[field];

  switch (operator) {
    case 'equals':
    case '==':
      return actualValue === expectedValue;
    
    case 'not_equals':
    case '!=':
      return actualValue !== expectedValue;
    
    case 'greater_than':
    case '>':
      return actualValue > expectedValue;
    
    case 'less_than':
    case '<':
      return actualValue < expectedValue;
    
    case 'greater_or_equal':
    case '>=':
      return actualValue >= expectedValue;
    
    case 'less_or_equal':
    case '<=':
      return actualValue <= expectedValue;
    
    case 'in':
      return Array.isArray(expectedValue) && expectedValue.includes(actualValue);
    
    case 'not_in':
      return Array.isArray(expectedValue) && !expectedValue.includes(actualValue);
    
    case 'contains':
      return typeof actualValue === 'string' && actualValue.includes(expectedValue);
    
    case 'starts_with':
      return typeof actualValue === 'string' && actualValue.startsWith(expectedValue);
    
    case 'ends_with':
      return typeof actualValue === 'string' && actualValue.endsWith(expectedValue);
    
    case 'regex':
      return typeof actualValue === 'string' && new RegExp(expectedValue).test(actualValue);
    
    default:
      logger.warn('Unknown operator:', { operator, field, expectedValue, actualValue });
      return true;
  }
}

/**
 * Log permission check for audit purposes
 */
async function logPermissionCheck(auditLog: AuditLog): Promise<void> {
  try {
    // In a real implementation, you would store this in an audit table
    // For now, we'll use structured logging
    logger.info('Permission check audit', {
      type: 'permission_audit',
      userId: auditLog.userId,
      tenantId: auditLog.tenantId,
      action: auditLog.action,
      resource: auditLog.resource,
      permission: auditLog.permission,
      granted: auditLog.granted,
      timestamp: auditLog.timestamp,
      ipAddress: auditLog.ipAddress,
      userAgent: auditLog.userAgent,
      conditions: auditLog.conditions
    });

    // You could also increment metrics here
    // metrics.increment('rbac.permission_checks.total', {
    //   granted: auditLog.granted.toString(),
    //   permission: auditLog.permission
    // });
  } catch (error) {
    logger.error('Error logging permission check:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      auditLog
    });
  }
}

/**
 * Middleware for rate limiting permission checks per user
 */
export const permissionRateLimitMiddleware = (
  maxChecksPerMinute: number = 60
) => {
  const userChecks = new Map<string, { count: number; resetTime: number }>();
  
  return async (c: Context, next: Next) => {
    const userId = c.get('userId');
    
    if (!userId) {
      await next();
      return;
    }

    const now = Date.now();
    const userKey = `${userId}:${c.get('tenantId') || 'global'}`;
    const userCheck = userChecks.get(userKey);
    
    if (!userCheck || now > userCheck.resetTime) {
      userChecks.set(userKey, {
        count: 1,
        resetTime: now + 60000 // 1 minute
      });
    } else {
      userCheck.count++;
      
      if (userCheck.count > maxChecksPerMinute) {
        logger.warn('Permission check rate limit exceeded', {
          userId,
          tenantId: c.get('tenantId'),
          count: userCheck.count,
          limit: maxChecksPerMinute
        });
        
        throw new HTTPException(429, { 
          message: 'Rate limit exceeded for permission checks' 
        });
      }
    }
    
    await next();
  };
};

/**
 * Middleware to check for suspicious permission patterns
 */
export const securityMonitoringMiddleware = async (c: Context, next: Next) => {
  const userId = c.get('userId');
  const tenantId = c.get('tenantId');
  const path = c.req.path;
  const method = c.req.method;
  
  try {
    await next();
  } catch (error) {
    // Log security events for failed permission checks
    if (error instanceof HTTPException && error.status === 403) {
      logger.warn('Permission denied - potential security event', {
        type: 'security_event',
        userId,
        tenantId,
        path,
        method,
        timestamp: new Date(),
        ipAddress: c.req.header('x-forwarded-for') || c.req.header('x-real-ip'),
        userAgent: c.req.header('user-agent')
      });
    }
    
    throw error;
  }
}; 