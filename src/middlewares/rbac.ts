/**
 * RBAC (Role-Based Access Control) Middleware
 *
 * Provides permission checking with conditional logic,
 * audit logging, rate limiting, and security monitoring.
 */

import type { Context, Next } from "hono";
import { HTTPException } from "hono/http-exception";
import { db } from "../db";
import {
  users,
  roles,
  permissions,
  rolePermissions,
  userRoles,
  userPermissions,
  conditionalPermissions,
  permissionPolicies,
} from "../db/schema";
import { eq, and, or, inArray, sql } from "drizzle-orm";
import { logger } from "../utils/observability";
import { getCache } from "../utils/cache";

import * as permissionService from "../services/permission.service";
import {
  getUserPermissionsFromCache,
  cacheUserPermissions,
} from "../utils/permissionCache";

// Initialize cache instance
const cache = getCache();

// Rate limiting for permission checks
const permissionCheckLimiter = new Map<
  string,
  { count: number; resetTime: number }
>();
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX_CHECKS = 100; // Max permission checks per minute per user

// Audit log types
export interface PermissionAuditLog {
  userId: string;
  tenantId?: string;
  permission: string;
  resource?: string;
  action: string;
  granted: boolean;
  reason: string;
  context: Record<string, any>;
  timestamp: Date;
  ipAddress?: string;
  userAgent?: string;
}

// Permission check context
export interface PermissionContext {
  userId: string;
  tenantId?: string;
  resource?: string;
  resourceId?: string;
  action: string;
  conditions?: Record<string, any>;
  metadata?: Record<string, any>;
}

// Permission check result
export interface PermissionResult {
  granted: boolean;
  reason: string;
  effectivePermissions: string[];
  conditionalChecks?: Array<{
    condition: string;
    passed: boolean;
    reason: string;
  }>;
  cacheHit: boolean;
  checkDuration: number;
}

/**
 * Basic permission middleware (maintains original functionality)
 */
export const permissionMiddleware = (permission: string) => {
  return async (c: Context, next: Next) => {
    try {
      const userId = c.get("userId");
      const tenantId = c.get("tenantId");

      if (!userId) {
        throw new HTTPException(401, { message: "Unauthorized" });
      }

      // Check if permissions are cached
      const cachedPermissions = await getUserPermissionsFromCache(
        userId,
        tenantId,
      );

      if (cachedPermissions) {
        // Use cached permissions
        // Check for direct match or wildcard match
        const hasDirectMatch = cachedPermissions.includes(permission);
        const hasWildcardMatch = cachedPermissions.some((cachedPerm) =>
          permissionService.permissionMatchesPattern(permission, cachedPerm),
        );

        if (hasDirectMatch || hasWildcardMatch) {
          await next();
          return;
        }
      } else {
        // Get permissions from database
        const hasPermission = await permissionService.userHasPermission(
          userId,
          permission,
          tenantId,
        );

        if (hasPermission) {
          // Cache permissions for future requests
          const allPermissions =
            await permissionService.getAllPermissionsForUser(userId, tenantId);
          await cacheUserPermissions(
            userId,
            tenantId,
            allPermissions.map((p) => p.name),
          );

          await next();
          return;
        }
      }

      throw new HTTPException(403, {
        message: `Permission denied: ${permission} required`,
      });
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      logger.error("Permission middleware error:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        permission,
        userId: c.get("userId"),
      });
      throw new HTTPException(500, { message: "Internal server error" });
    }
  };
};

/**
 * Any permission middleware (maintains original functionality)
 */
export const anyPermissionMiddleware = (permissions: string[]) => {
  return async (c: Context, next: Next) => {
    try {
      const userId = c.get("userId");
      const tenantId = c.get("tenantId");

      if (!userId) {
        throw new HTTPException(401, { message: "Unauthorized" });
      }

      // Check if permissions are cached
      const cachedPermissions = await getUserPermissionsFromCache(
        userId,
        tenantId,
      );

      if (cachedPermissions) {
        // Use cached permissions
        // Check for direct match or wildcard match for any permission
        const hasAnyPermission = permissions.some((permission) => {
          const hasDirectMatch = cachedPermissions.includes(permission);
          const hasWildcardMatch = cachedPermissions.some((cachedPerm) =>
            permissionService.permissionMatchesPattern(permission, cachedPerm),
          );
          return hasDirectMatch || hasWildcardMatch;
        });

        if (hasAnyPermission) {
          await next();
          return;
        }
      } else {
        // Get permissions from database
        const hasAnyPermission = await permissionService.userHasAnyPermission(
          userId,
          permissions,
          tenantId,
        );

        if (hasAnyPermission) {
          // Cache permissions for future requests
          const allPermissions =
            await permissionService.getAllPermissionsForUser(userId, tenantId);
          await cacheUserPermissions(
            userId,
            tenantId,
            allPermissions.map((p) => p.name),
          );

          await next();
          return;
        }
      }

      throw new HTTPException(403, {
        message: `Permission denied: One of [${permissions.join(", ")}] required`,
      });
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      logger.error("Permission middleware error:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        permissions,
        userId: c.get("userId"),
      });
      throw new HTTPException(500, { message: "Internal server error" });
    }
  };
};

/**
 * All permissions middleware (maintains original functionality)
 */
export const allPermissionsMiddleware = (permissions: string[]) => {
  return async (c: Context, next: Next) => {
    try {
      const userId = c.get("userId");
      const tenantId = c.get("tenantId");

      if (!userId) {
        throw new HTTPException(401, { message: "Unauthorized" });
      }

      // Check if permissions are cached
      const cachedPermissions = await getUserPermissionsFromCache(
        userId,
        tenantId,
      );

      if (cachedPermissions) {
        // Use cached permissions
        // Check for direct match or wildcard match for all permissions
        const hasAllPermissions = permissions.every((permission) => {
          const hasDirectMatch = cachedPermissions.includes(permission);
          const hasWildcardMatch = cachedPermissions.some((cachedPerm) =>
            permissionService.permissionMatchesPattern(permission, cachedPerm),
          );
          return hasDirectMatch || hasWildcardMatch;
        });

        if (hasAllPermissions) {
          await next();
          return;
        }
      } else {
        // Get permissions from database
        const hasAllPermissions = await permissionService.userHasAllPermissions(
          userId,
          permissions,
          tenantId,
        );

        if (hasAllPermissions) {
          // Cache permissions for future requests
          const allPermissions =
            await permissionService.getAllPermissionsForUser(userId, tenantId);
          await cacheUserPermissions(
            userId,
            tenantId,
            allPermissions.map((p) => p.name),
          );

          await next();
          return;
        }
      }

      throw new HTTPException(403, {
        message: `Permission denied: All of [${permissions.join(", ")}] required`,
      });
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }
      logger.error("Permission middleware error:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        permissions,
        userId: c.get("userId"),
      });
      throw new HTTPException(500, { message: "Internal server error" });
    }
  };
};

/**
 * Advanced RBAC middleware factory with additional features
 */
export function rbacMiddleware(
  requiredPermission: string,
  options: {
    resource?: string;
    action?: string;
    allowConditional?: boolean;
    skipCache?: boolean;
    auditLog?: boolean;
    rateLimitBypass?: boolean;
  } = {},
) {
  return async (c: Context, next: Next) => {
    const startTime = Date.now();

    try {
      // Extract user and tenant info
      const userId = c.get("userId") as string;
      const tenantId = c.get("tenantId") as string | undefined;

      if (!userId) {
        throw new HTTPException(401, { message: "Authentication required" });
      }

      // Rate limiting check
      if (!options.rateLimitBypass && !checkRateLimit(userId)) {
        await logSecurityEvent(c, "RATE_LIMIT_EXCEEDED", {
          userId,
          permission: requiredPermission,
          attempts: permissionCheckLimiter.get(userId)?.count || 0,
        });
        throw new HTTPException(429, { message: "Too many permission checks" });
      }

      // Build permission context
      const context: PermissionContext = {
        userId,
        tenantId,
        resource: options.resource,
        action: options.action || "access",
        conditions: extractConditions(c),
        metadata: {
          route: c.req.path,
          method: c.req.method,
          userAgent: c.req.header("user-agent"),
          ipAddress: getClientIP(c),
        },
      };

      // Check permission
      const result = await checkPermission(
        requiredPermission,
        context,
        options,
      );

      // Audit logging
      if (options.auditLog !== false) {
        await logPermissionCheck(context, requiredPermission, result);
      }

      // Security monitoring
      await monitorSecurityEvents(context, result);

      if (!result.granted) {
        throw new HTTPException(403, {
          message: `Access denied: ${result.reason}`,
        });
      }

      // Add permission info to context for downstream use
      c.set("permissionResult", result);
      c.set("effectivePermissions", result.effectivePermissions);

      await next();
    } catch (error) {
      if (error instanceof HTTPException) {
        throw error;
      }

      logger.error("RBAC middleware error:", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        userId: c.get("userId"),
        permission: requiredPermission,
        path: c.req.path,
      });

      throw new HTTPException(500, { message: "Permission check failed" });
    }
  };
}

/**
 * Check if user has permission with advanced logic
 */
export async function checkPermission(
  permission: string,
  context: PermissionContext,
  options: {
    allowConditional?: boolean;
    skipCache?: boolean;
  } = {},
): Promise<PermissionResult> {
  const startTime = Date.now();

  try {
    // Check cache first
    if (!options.skipCache) {
      const cached = await getCachedPermission(
        context.userId,
        permission,
        context.tenantId,
      );
      if (cached) {
        return {
          ...cached,
          cacheHit: true,
          checkDuration: Date.now() - startTime,
        };
      }
    }

    // Get user's effective permissions
    const effectivePermissions = await getUserEffectivePermissions(
      context.userId,
      context.tenantId,
    );

    // Direct permission check
    if (
      effectivePermissions.includes(permission) ||
      effectivePermissions.includes("*")
    ) {
      const result: PermissionResult = {
        granted: true,
        reason: "Direct permission granted",
        effectivePermissions,
        cacheHit: false,
        checkDuration: Date.now() - startTime,
      };

      await cachePermissionResult(
        context.userId,
        permission,
        context.tenantId,
        result,
      );
      return result;
    }

    // Pattern matching for hierarchical permissions
    const matchedPermission = findMatchingPermission(
      permission,
      effectivePermissions,
    );
    if (matchedPermission) {
      const result: PermissionResult = {
        granted: true,
        reason: `Pattern matched: ${matchedPermission}`,
        effectivePermissions,
        cacheHit: false,
        checkDuration: Date.now() - startTime,
      };

      await cachePermissionResult(
        context.userId,
        permission,
        context.tenantId,
        result,
      );
      return result;
    }

    // Conditional permission check
    if (options.allowConditional) {
      const conditionalResult = await checkConditionalPermissions(
        permission,
        context,
        effectivePermissions,
      );

      if (conditionalResult.granted) {
        await cachePermissionResult(
          context.userId,
          permission,
          context.tenantId,
          conditionalResult,
        );
        return {
          ...conditionalResult,
          checkDuration: Date.now() - startTime,
        };
      }
    }

    // Permission denied
    const result: PermissionResult = {
      granted: false,
      reason: "Permission not found",
      effectivePermissions,
      cacheHit: false,
      checkDuration: Date.now() - startTime,
    };

    await cachePermissionResult(
      context.userId,
      permission,
      context.tenantId,
      result,
    );
    return result;
  } catch (error) {
    logger.error("Permission check error:", {
      error: error instanceof Error ? error.message : "Unknown error",
      permission,
      context,
    });

    return {
      granted: false,
      reason: "Permission check failed",
      effectivePermissions: [],
      cacheHit: false,
      checkDuration: Date.now() - startTime,
    };
  }
}

/**
 * Get user's effective permissions from all sources
 */
async function getUserEffectivePermissions(
  userId: string,
  tenantId?: string,
): Promise<string[]> {
  const permissions = new Set<string>();

  // Get direct user permissions
  const directPermissions = await db
    .select({ permission: permissions })
    .from(userPermissions)
    .innerJoin(permissions, eq(userPermissions.permissionId, permissions.id))
    .where(
      and(
        eq(userPermissions.userId, userId),
        tenantId ? eq(userPermissions.tenantId, tenantId) : undefined,
      ),
    );

  directPermissions.forEach((dp) => permissions.add(dp.permission.name));

  // Get role-based permissions
  const rolePermissionsList = await db
    .select({ permission: permissions })
    .from(userRoles)
    .innerJoin(rolePermissions, eq(userRoles.roleId, rolePermissions.roleId))
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(
      and(
        eq(userRoles.userId, userId),
        tenantId ? eq(userRoles.tenantId, tenantId) : undefined,
      ),
    );

  rolePermissionsList.forEach((rp) => permissions.add(rp.permission.name));

  return Array.from(permissions);
}

/**
 * Check conditional permissions
 */
async function checkConditionalPermissions(
  permission: string,
  context: PermissionContext,
  effectivePermissions: string[],
): Promise<PermissionResult> {
  const conditionalChecks: PermissionResult["conditionalChecks"] = [];

  // Get conditional permissions for this user/permission
  const conditionalPerms = await db
    .select()
    .from(conditionalPermissions)
    .where(
      and(
        eq(conditionalPermissions.userId, context.userId),
        eq(conditionalPermissions.permission, permission),
        context.tenantId
          ? eq(conditionalPermissions.tenantId, context.tenantId)
          : undefined,
      ),
    );

  for (const condPerm of conditionalPerms) {
    const condition = JSON.parse(condPerm.condition);
    const passed = evaluateCondition(condition, context);

    conditionalChecks.push({
      condition: condPerm.condition,
      passed,
      reason: passed ? "Condition met" : "Condition not met",
    });

    if (passed) {
      return {
        granted: true,
        reason: "Conditional permission granted",
        effectivePermissions,
        conditionalChecks,
        cacheHit: false,
        checkDuration: 0,
      };
    }
  }

  return {
    granted: false,
    reason: "No conditional permissions matched",
    effectivePermissions,
    conditionalChecks,
    cacheHit: false,
    checkDuration: 0,
  };
}

/**
 * Evaluate a condition against the context
 */
function evaluateCondition(
  condition: any,
  context: PermissionContext,
): boolean {
  try {
    // Simple condition evaluation
    // TODO: In a real implementation, this would be more sophisticated

    if (condition.type === "time_range") {
      const now = new Date();
      const start = new Date(condition.start);
      const end = new Date(condition.end);
      return now >= start && now <= end;
    }

    if (condition.type === "resource_owner") {
      return context.conditions?.resourceOwnerId === context.userId;
    }

    if (condition.type === "ip_range") {
      const userIP = context.metadata?.ipAddress;
      return userIP && condition.allowedIPs.includes(userIP);
    }

    if (condition.type === "custom") {
      // Evaluate custom JavaScript condition (be very careful with this)
      // FIXME: This is a simplified example - real implementation would need sandboxing
      const func = new Function("context", `return ${condition.expression}`);
      return func(context);
    }

    return false;
  } catch (error) {
    logger.error("Condition evaluation error:", { error, condition, context });
    return false;
  }
}

/**
 * Find matching permission using pattern matching
 */
function findMatchingPermission(
  requested: string,
  available: string[],
): string | null {
  // Exact match
  if (available.includes(requested)) {
    return requested;
  }

  // Wildcard patterns
  for (const perm of available) {
    if (perm.endsWith("*")) {
      const prefix = perm.slice(0, -1);
      if (requested.startsWith(prefix)) {
        return perm;
      }
    }

    if (perm.includes("*")) {
      const regex = new RegExp(perm.replace(/\*/g, ".*"));
      if (regex.test(requested)) {
        return perm;
      }
    }
  }

  return null;
}

/**
 * Rate limiting check
 */
function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const userLimit = permissionCheckLimiter.get(userId);

  if (!userLimit || now > userLimit.resetTime) {
    permissionCheckLimiter.set(userId, {
      count: 1,
      resetTime: now + RATE_LIMIT_WINDOW,
    });
    return true;
  }

  if (userLimit.count >= RATE_LIMIT_MAX_CHECKS) {
    return false;
  }

  userLimit.count++;
  return true;
}

/**
 * Cache permission result
 */
async function cachePermissionResult(
  userId: string,
  permission: string,
  tenantId: string | undefined,
  result: PermissionResult,
): Promise<void> {
  try {
    const key = `perm:${userId}:${permission}:${tenantId || "global"}`;
    await cache.set(key, JSON.stringify(result), 300); // 5 minutes TTL
  } catch (error) {
    logger.error("Permission cache error:", { error, userId, permission });
  }
}

/**
 * Get cached permission result
 */
async function getCachedPermission(
  userId: string,
  permission: string,
  tenantId: string | undefined,
): Promise<PermissionResult | null> {
  try {
    const key = `perm:${userId}:${permission}:${tenantId || "global"}`;
    const cached = await cache.get(key);
    return cached ? JSON.parse(cached) : null;
  } catch (error) {
    logger.error("Permission cache retrieval error:", {
      error,
      userId,
      permission,
    });
    return null;
  }
}

/**
 * Log permission check for audit
 */
async function logPermissionCheck(
  context: PermissionContext,
  permission: string,
  result: PermissionResult,
): Promise<void> {
  try {
    const auditLog: PermissionAuditLog = {
      userId: context.userId,
      tenantId: context.tenantId,
      permission,
      resource: context.resource,
      action: context.action,
      granted: result.granted,
      reason: result.reason,
      context: {
        effectivePermissions: result.effectivePermissions,
        conditionalChecks: result.conditionalChecks,
        cacheHit: result.cacheHit,
        checkDuration: result.checkDuration,
        ...context.metadata,
      },
      timestamp: new Date(),
      ipAddress: context.metadata?.ipAddress,
      userAgent: context.metadata?.userAgent,
    };

    // Store in dedicated audit log system
    logger.info("Permission check audit", auditLog);

    // Store in database for compliance
    await storeAuditLog(auditLog);
  } catch (error) {
    logger.error("Audit logging error:", { error, context, permission });
  }
}

/**
 * Monitor for security events
 */
async function monitorSecurityEvents(
  context: PermissionContext,
  result: PermissionResult,
): Promise<void> {
  try {
    // Monitor for suspicious patterns
    if (!result.granted) {
      await checkForSuspiciousActivity(context);
    }

    // Monitor for privilege escalation attempts
    if (context.action === "admin" || context.resource === "admin") {
      await logSecurityEvent(null, "ADMIN_ACCESS_ATTEMPT", {
        userId: context.userId,
        granted: result.granted,
        resource: context.resource,
        action: context.action,
      });
    }
  } catch (error) {
    logger.error("Security monitoring error:", { error, context });
  }
}

/**
 * Check for suspicious activity patterns
 */
async function checkForSuspiciousActivity(
  context: PermissionContext,
): Promise<void> {
  const userId = context.userId;
  const timeWindow = 5 * 60 * 1000; // 5 minutes

  // This would typically query a more sophisticated audit log system
  // For now, we'll use a simple in-memory counter
  const key = `failed_perms:${userId}`;
  const current = await cache.get(key);
  const count = current ? parseInt(current) + 1 : 1;

  await cache.set(key, count.toString(), timeWindow / 1000);

  if (count > 10) {
    // Threshold for suspicious activity
    await logSecurityEvent(null, "SUSPICIOUS_PERMISSION_ACTIVITY", {
      userId,
      failedAttempts: count,
      timeWindow: timeWindow / 1000,
      lastAttempt: {
        permission: context.resource,
        action: context.action,
        ipAddress: context.metadata?.ipAddress,
      },
    });
  }
}

/**
 * Log security events
 */
async function logSecurityEvent(
  c: Context | null,
  eventType: string,
  details: Record<string, any>,
): Promise<void> {
  try {
    const securityEvent = {
      type: eventType,
      timestamp: new Date(),
      details,
      severity: getSeverityLevel(eventType),
      source: "rbac_middleware",
    };

    logger.warn(`Security event: ${eventType}`, securityEvent);

    // Send to security monitoring systems
    await sendToSecurityMonitoring(securityEvent);
  } catch (error) {
    logger.error("Security event logging error:", {
      error,
      eventType,
      details,
    });
  }
}

/**
 * Get severity level for security events
 */
function getSeverityLevel(
  eventType: string,
): "low" | "medium" | "high" | "critical" {
  const severityMap: Record<string, "low" | "medium" | "high" | "critical"> = {
    RATE_LIMIT_EXCEEDED: "medium",
    SUSPICIOUS_PERMISSION_ACTIVITY: "high",
    ADMIN_ACCESS_ATTEMPT: "medium",
    PRIVILEGE_ESCALATION: "critical",
  };

  return severityMap[eventType] || "low";
}

/**
 * Extract conditions from request context
 */
function extractConditions(c: Context): Record<string, any> {
  return {
    resourceOwnerId: c.req.query("resourceOwnerId"),
    departmentId: c.req.query("departmentId"),
    projectId: c.req.query("projectId"),
    // Add more context extraction as needed
  };
}

/**
 * Get client IP address
 */
function getClientIP(c: Context): string {
  return (
    c.req.header("x-forwarded-for") ||
    c.req.header("x-real-ip") ||
    c.req.header("cf-connecting-ip") ||
    "unknown"
  );
}

/**
 * Bulk permission check for multiple permissions
 */
export async function checkMultiplePermissions(
  permissions: string[],
  context: PermissionContext,
  options: { requireAll?: boolean } = {},
): Promise<{
  granted: boolean;
  results: Record<string, PermissionResult>;
  summary: {
    total: number;
    granted: number;
    denied: number;
  };
}> {
  const results: Record<string, PermissionResult> = {};
  let grantedCount = 0;

  for (const permission of permissions) {
    const result = await checkPermission(permission, context);
    results[permission] = result;

    if (result.granted) {
      grantedCount++;
    }
  }

  const granted = options.requireAll
    ? grantedCount === permissions.length
    : grantedCount > 0;

  return {
    granted,
    results,
    summary: {
      total: permissions.length,
      granted: grantedCount,
      denied: permissions.length - grantedCount,
    },
  };
}

/**
 * Store audit log in database for compliance
 */
async function storeAuditLog(auditLog: PermissionAuditLog): Promise<void> {
  try {
    // Store in database audit log table
    await db.execute(sql`
      INSERT INTO audit_logs (
        user_id, tenant_id, permission, resource, action, granted, reason, 
        context, timestamp, ip_address, user_agent
      ) VALUES (
        ${auditLog.userId},
        ${auditLog.tenantId || null},
        ${auditLog.permission},
        ${auditLog.resource || null},
        ${auditLog.action},
        ${auditLog.granted},
        ${auditLog.reason},
        ${JSON.stringify(auditLog.context)},
        ${auditLog.timestamp.toISOString()},
        ${auditLog.ipAddress || null},
        ${auditLog.userAgent || null}
      )
    `);

    // Also store in cache for recent access
    const cacheKey = `audit:${auditLog.userId}:${Date.now()}`;
    await cache.set(cacheKey, auditLog, 3600); // Cache for 1 hour

    logger.debug("Audit log stored successfully", {
      userId: auditLog.userId,
      permission: auditLog.permission,
      granted: auditLog.granted,
    });
  } catch (error) {
    logger.error("Failed to store audit log", {
      error: error instanceof Error ? error.message : "Unknown error",
      auditLog: {
        userId: auditLog.userId,
        permission: auditLog.permission,
        granted: auditLog.granted,
      },
    });
  }
}

/**
 * Send security event to monitoring systems
 */
async function sendToSecurityMonitoring(securityEvent: {
  type: string;
  timestamp: Date;
  details: Record<string, any>;
  severity: "low" | "medium" | "high" | "critical";
  source: string;
}): Promise<void> {
  try {
    // Store in database security events table
    await db.execute(sql`
      INSERT INTO security_events (
        event_type, timestamp, details, severity, source
      ) VALUES (
        ${securityEvent.type},
        ${securityEvent.timestamp.toISOString()},
        ${JSON.stringify(securityEvent.details)},
        ${securityEvent.severity},
        ${securityEvent.source}
      )
    `);

    // Send to external security monitoring systems
    // This could integrate with services like Splunk, DataDog, etc.
    if (process.env.SECURITY_WEBHOOK_URL) {
      try {
        await fetch(process.env.SECURITY_WEBHOOK_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.SECURITY_WEBHOOK_TOKEN}`,
          },
          body: JSON.stringify({
            ...securityEvent,
            timestamp: securityEvent.timestamp.toISOString(),
            environment: process.env.NODE_ENV,
            service: "honobp-rbac",
          }),
        });
      } catch (webhookError) {
        logger.warn("Failed to send security event to webhook", {
          error:
            webhookError instanceof Error
              ? webhookError.message
              : "Unknown error",
          eventType: securityEvent.type,
        });
      }
    }

    // Send critical events to notification service
    if (
      securityEvent.severity === "critical" ||
      securityEvent.severity === "high"
    ) {
      try {
        const notificationService = await import(
          "../services/notification.service"
        );
        await notificationService.sendAdminAlerts({
          type: "security_alert",
          severity: securityEvent.severity,
          title: `Security Event: ${securityEvent.type}`,
          message: `A ${securityEvent.severity} security event has been detected: ${securityEvent.type}`,
          metadata: securityEvent.details,
          tenantId: securityEvent.details.tenantId,
        });
      } catch (notificationError) {
        logger.warn("Failed to send security alert notification", {
          error:
            notificationError instanceof Error
              ? notificationError.message
              : "Unknown error",
          eventType: securityEvent.type,
        });
      }
    }

    // Cache recent security events for dashboard
    const cacheKey = `security_event:${securityEvent.type}:${Date.now()}`;
    await cache.set(cacheKey, securityEvent, 24 * 3600); // Cache for 24 hours

    logger.debug("Security event sent to monitoring systems", {
      type: securityEvent.type,
      severity: securityEvent.severity,
    });
  } catch (error) {
    logger.error("Failed to send security event to monitoring systems", {
      error: error instanceof Error ? error.message : "Unknown error",
      securityEvent: {
        type: securityEvent.type,
        severity: securityEvent.severity,
      },
    });
  }
}
