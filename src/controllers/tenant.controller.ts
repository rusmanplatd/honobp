import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import * as tenantService from "../services/tenant.service";
import { isValidUlid } from "../utils/ulid";
import { logger } from "../utils/observability";
import { validateRequest, validateRequestAndThrow } from "../utils/validator";
import { z } from "zod";
import { TenantSchema, ErrorSchema, PaginationSchema } from "../utils/openapi";
import { db } from "../db";
import { eq, sql, and } from "drizzle-orm";
import { userTenants, roles, permissions, tenants } from "../db/schema";
import {
  tenantSchema,
  createTenantSchema,
  updateTenantSchema,
  tenantIdParamSchema,
  tenantResponseSchema,
  tenantsResponseSchema,
  errorResponseSchema,
  bulkCreateTenantsSchema,
  bulkUpdateTenantsSchema,
  bulkDeleteTenantsSchema,
  tenantStatsSchema,
  tenantSettingsSchema,
  tenantThemeSchema,
} from "../schemas/tenant.schema";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  createdResponse,
  handleControllerError,
  badRequestResponse,
} from "../utils/responseUtils";

// Schemas are now imported from ../schemas/tenant.schema.ts

/**
 * Get all tenants
 */
export async function getAllTenants(c: Context) {
  try {
    // Check if we should include inactive tenants
    const includeInactive = c.req.query("includeInactive") === "true";

    // Get tenants with options
    const result = await tenantService.getAllTenants(includeInactive);

    return successResponse(c, result);
  } catch (error) {
    return handleControllerError(c, error, "tenants");
  }
}

/**
 * Get tenant by ID
 */
export async function getTenantById(c: Context) {
  try {
    const tenantId = c.req.param("id");

    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return notFoundResponse(c, "Tenant not found");
    }

    return successResponse(c, tenant);
  } catch (error) {
    return handleControllerError(c, error, "tenant");
  }
}

/**
 * Create a new tenant
 */
export async function createTenant(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, createTenantSchema);

    // Check if domain is already in use
    if (data.domain) {
      const existingTenant = await tenantService.getTenantByDomain(data.domain);
      if (existingTenant) {
        return errorResponse(c, "Domain already in use", 409);
      }
    }

    // Convert settings to string if it's an object
    const tenantData = {
      ...data,
      settings: data.settings
        ? typeof data.settings === "string"
          ? data.settings
          : JSON.stringify(data.settings)
        : null,
    };

    const newTenant = await tenantService.createTenant(tenantData);

    return createdResponse(c, newTenant);
  } catch (error) {
    return handleControllerError(c, error, "tenant creation");
  }
}

/**
 * Update a tenant
 */
export async function updateTenant(c: Context) {
  try {
    const tenantId = c.req.param("id");
    const data = await validateRequestAndThrow(c, updateTenantSchema);

    // Check if domain is already in use by another tenant
    if (data.domain) {
      const existingTenant = await tenantService.getTenantByDomain(data.domain);
      if (existingTenant && existingTenant.id !== tenantId) {
        return errorResponse(c, "Domain already in use by another tenant", 409);
      }
    }

    // Convert settings to string if it's an object
    const tenantData = {
      ...data,
      settings: data.settings
        ? typeof data.settings === "string"
          ? data.settings
          : JSON.stringify(data.settings)
        : undefined,
    };

    const updatedTenant = await tenantService.updateTenant(
      tenantId,
      tenantData,
    );
    if (!updatedTenant) {
      return notFoundResponse(c, "Tenant not found");
    }

    return successResponse(c, updatedTenant);
  } catch (error) {
    return handleControllerError(c, error, "tenant update");
  }
}

/**
 * Delete a tenant
 */
export async function deleteTenant(c: Context) {
  try {
    const tenantId = c.req.param("id");
    if (!tenantId) {
      return errorResponse(c, "Invalid tenant ID", 400);
    }

    const success = await tenantService.deleteTenant(tenantId);

    if (!success) {
      return notFoundResponse(c, "Tenant not found");
    }

    return successResponse(c, { message: "Tenant deleted successfully" });
  } catch (error) {
    return handleControllerError(c, error, "tenant deletion");
  }
}

/**
 * Get tenant children
 */
export const getTenantChildren = async (c: Context) => {
  try {
    const id = c.req.param("id");

    // Validate ULID format
    if (!isValidUlid(id)) {
      return errorResponse(c, "Invalid tenant ID format", 400);
    }

    // Get child tenants
    const children = await tenantService.getChildTenants(id);
    return successResponse(c, children);
  } catch (error) {
    return handleControllerError(c, error, "tenant children");
  }
};

/**
 * Get tenant ancestors
 */
export const getTenantAncestors = async (c: Context) => {
  try {
    const id = c.req.param("id");

    // Validate ULID format
    if (!isValidUlid(id)) {
      return errorResponse(c, "Invalid tenant ID format", 400);
    }

    const ancestors = await tenantService.getTenantAncestors(id);
    return successResponse(c, ancestors);
  } catch (error) {
    return handleControllerError(c, error, "tenant ancestors");
  }
};

/**
 * Get tenant tree (ancestors and descendants)
 */
export const getTenantTree = async (c: Context) => {
  try {
    const id = c.req.param("id");

    // Validate ULID format
    if (!isValidUlid(id)) {
      return errorResponse(c, "Invalid tenant ID format", 400);
    }

    const tenant = await tenantService.getTenantById(id);

    if (!tenant) {
      return notFoundResponse(c, "Tenant not found");
    }

    const ancestors = await tenantService.getTenantAncestors(id);
    const descendants = await tenantService.getTenantDescendants(id);

    return successResponse(c, {
      tenant,
      ancestors,
      descendants,
    });
  } catch (error) {
    return handleControllerError(c, error, "tenant tree");
  }
};

/**
 * Get root tenants (tenants without parents)
 */
export const getRootTenants = async (c: Context) => {
  try {
    const rootTenants = await tenantService.getRootTenants();
    return successResponse(c, rootTenants);
  } catch (error) {
    return handleControllerError(c, error, "root tenants");
  }
};

/**
 * Add user to tenant
 */
export const addUserToTenant = async (c: Context) => {
  try {
    const id = c.req.param("id");
    const userId = c.req.param("userId") || "";
    const body = await c.req.json();
    const isPrimary = body.isPrimary === true;

    // Validate ULID format
    if (!isValidUlid(id)) {
      return errorResponse(c, "Invalid tenant ID format", 400);
    }

    if (!isValidUlid(userId)) {
      return errorResponse(c, "Invalid user ID format", 400);
    }

    // Add user to tenant
    const result = await tenantService.addUserToTenant(userId, id, isPrimary);

    if (result) {
      return successResponse(c, {
        message: `User added to tenant successfully`,
      });
    } else {
      return errorResponse(c, "Failed to add user to tenant", 500);
    }
  } catch (error) {
    return handleControllerError(c, error, "add user to tenant");
  }
};

/**
 * Remove user from tenant
 */
export const removeUserFromTenant = async (c: Context) => {
  try {
    const id = c.req.param("id");
    const userId = c.req.param("userId");

    // Validate ULID format
    if (!isValidUlid(id)) {
      return errorResponse(c, "Invalid tenant ID format", 400);
    }

    if (!isValidUlid(userId)) {
      return errorResponse(c, "Invalid user ID format", 400);
    }

    // Remove user from tenant
    const result = await tenantService.removeUserFromTenant(userId, id);

    if (result) {
      return successResponse(c, {
        message: `User removed from tenant successfully`,
      });
    } else {
      return errorResponse(c, "Failed to remove user from tenant", 500);
    }
  } catch (error) {
    return handleControllerError(c, error, "remove user from tenant");
  }
};

/**
 * Set user's primary tenant
 */
export const setUserPrimaryTenant = async (c: Context) => {
  try {
    const id = c.req.param("id");
    const userId = c.req.param("userId");

    // Validate ULID format
    if (!isValidUlid(id)) {
      return badRequestResponse(c, "Invalid tenant ID format");
    }

    if (!isValidUlid(userId)) {
      return badRequestResponse(c, "Invalid user ID format");
    }

    // Set primary tenant
    const result = await tenantService.setUserPrimaryTenant(userId, id);

    if (result) {
      return successResponse(c, {
        message: `Tenant set as primary for user successfully`,
      });
    } else {
      return errorResponse(c, "Failed to set primary tenant", 500);
    }
  } catch (error) {
    return handleControllerError(c, error, "set primary tenant");
  }
};

/**
 * Get current tenant
 */
export async function getCurrentTenant(c: Context) {
  try {
    const tenantId = c.get("tenantId") as string | undefined;
    if (!tenantId) {
      return errorResponse(c, "No tenant context available", 400);
    }

    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return notFoundResponse(c, "Tenant not found");
    }

    return successResponse(c, tenant);
  } catch (error) {
    return handleControllerError(c, error, "current tenant");
  }
}

/**
 * Get tenant analytics
 */
export const getTenantAnalytics = async (c: Context) => {
  try {
    const id = c.req.param("id");

    // Validate ULID format
    if (!isValidUlid(id)) {
      return badRequestResponse(c, "Invalid tenant ID format");
    }

    const analytics = await tenantService.getTenantAnalytics(id);

    if (!analytics) {
      return notFoundResponse(c, "Tenant not found or analytics unavailable");
    }

    return successResponse(c, analytics);
  } catch (error) {
    return handleControllerError(c, error, "tenant analytics");
  }
};

/**
 * Bulk create tenants
 */
export async function bulkCreateTenants(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, bulkCreateTenantsSchema);

    // Process tenants to ensure settings are properly formatted
    const processedTenants = data.tenants.map((tenant) => ({
      ...tenant,
      settings: tenant.settings
        ? typeof tenant.settings === "string"
          ? tenant.settings
          : JSON.stringify(tenant.settings)
        : null,
    }));

    const result = await tenantService.bulkCreateTenants(processedTenants);

    return successResponse(c, result);
  } catch (error) {
    return handleControllerError(c, error, "bulk tenant creation");
  }
}

/**
 * Archive tenant
 */
export const archiveTenant = async (c: Context) => {
  try {
    const id = c.req.param("id");

    // Validate ULID format
    if (!isValidUlid(id)) {
      return badRequestResponse(c, "Invalid tenant ID format");
    }

    const body = await c.req.json().catch(() => ({}));
    const archiveReason = body.reason;

    const success = await tenantService.archiveTenant(id, archiveReason);

    if (!success) {
      return notFoundResponse(
        c,
        "Failed to archive tenant or tenant not found",
      );
    }

    return successResponse(c, {
      message: "Tenant archived successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "tenant archive");
  }
};

/**
 * Restore tenant
 */
export const restoreTenant = async (c: Context) => {
  try {
    const id = c.req.param("id");

    // Validate ULID format
    if (!isValidUlid(id)) {
      return badRequestResponse(c, "Invalid tenant ID format");
    }

    const success = await tenantService.restoreTenant(id);

    if (!success) {
      return notFoundResponse(
        c,
        "Failed to restore tenant or tenant not found",
      );
    }

    return successResponse(c, {
      message: "Tenant restored successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "tenant restore");
  }
};

/**
 * Bulk update tenants
 */
export async function bulkUpdateTenants(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, bulkUpdateTenantsSchema);

    // Process tenant updates to ensure settings are properly formatted
    const processedTenants = data.tenants.map((tenant) => ({
      id: tenant.id,
      data: {
        ...tenant.data,
        settings: tenant.data.settings
          ? typeof tenant.data.settings === "string"
            ? tenant.data.settings
            : JSON.stringify(tenant.data.settings)
          : undefined,
      },
    }));

    const result = await tenantService.bulkUpdateTenants(processedTenants);

    return successResponse(c, result);
  } catch (error) {
    return handleControllerError(c, error, "bulk tenant update");
  }
}

/**
 * Bulk delete tenants
 */
export async function bulkDeleteTenants(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, bulkDeleteTenantsSchema);

    const result = await tenantService.bulkDeleteTenants(data.tenantIds);

    return successResponse(c, result);
  } catch (error) {
    return handleControllerError(c, error, "bulk tenant deletion");
  }
}

/**
 * Get tenant statistics
 */
export async function getTenantStats(c: Context) {
  try {
    const tenantId = c.req.param("id");

    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return notFoundResponse(c, "Tenant not found");
    }

    // Get user count
    const userCount = await db
      .select({ count: sql`count(*)` })
      .from(userTenants)
      .where(eq(userTenants.tenantId, tenantId))
      .then((result) => Number(result[0].count));

    // Get active user count
    const activeUserCount = await db
      .select({ count: sql`count(*)` })
      .from(userTenants)
      .where(
        and(
          eq(userTenants.tenantId, tenantId),
          eq(userTenants.status, "active"),
        ),
      )
      .then((result) => Number(result[0].count));

    // Get storage usage (placeholder - would need actual implementation)
    const storageUsage = {
      total: 1024 * 1024 * 100, // 100 MB example
      used: 1024 * 1024 * 30, // 30 MB example
      available: 1024 * 1024 * 70, // 70 MB example
    };

    // Get API usage (placeholder - would need actual implementation)
    const apiUsage = {
      total: 10000,
      used: 3500,
      remaining: 6500,
    };

    // Get last activity
    const lastActivity = new Date().toISOString();

    return successResponse(c, {
      id: tenant.id,
      name: tenant.name,
      domain: tenant.domain,
      plan: tenant.plan,
      status: tenant.status,
      createdAt: tenant.createdAt,
      updatedAt: tenant.updatedAt,
      users: {
        total: userCount,
        active: activeUserCount,
        inactive: userCount - activeUserCount,
      },
      storage: storageUsage,
      apiUsage,
      lastActivity,
    });
  } catch (error) {
    return handleControllerError(c, error, "tenant stats");
  }
}

/**
 * Update tenant settings
 */
export async function updateTenantSettings(c: Context) {
  try {
    const tenantId = c.req.param("id");
    const data = await validateRequestAndThrow(c, tenantSettingsSchema);

    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return notFoundResponse(c, "Tenant not found");
    }

    // Update settings
    const updatedSettings = await tenantService.updateTenantSettings(
      tenantId,
      data,
    );

    return successResponse(c, updatedSettings);
  } catch (error) {
    return handleControllerError(c, error, "tenant settings update");
  }
}

/**
 * Update tenant theme
 */
export async function updateTenantTheme(c: Context) {
  try {
    const tenantId = c.req.param("id");
    const data = await validateRequestAndThrow(c, tenantThemeSchema);

    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return notFoundResponse(c, "Tenant not found");
    }

    // Update theme
    const updatedTheme = await tenantService.updateTenantTheme(tenantId, data);

    return successResponse(c, updatedTheme);
  } catch (error) {
    return handleControllerError(c, error, "tenant theme update");
  }
}

/**
 * Get tenant by domain
 */
export async function getTenantByDomain(c: Context) {
  try {
    const domain = c.req.query("domain");
    if (!domain) {
      return errorResponse(c, "Domain parameter is required", 400);
    }

    const tenant = await tenantService.getTenantByDomain(domain);
    if (!tenant) {
      return notFoundResponse(c, "Tenant not found");
    }

    return successResponse(c, tenant);
  } catch (error) {
    return handleControllerError(c, error, "tenant by domain");
  }
}

/**
 * Activate tenant
 */
export async function activateTenant(c: Context) {
  try {
    const tenantId = c.req.param("id");

    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return notFoundResponse(c, "Tenant not found");
    }

    const updatedTenant = await tenantService.updateTenant(tenantId, {
      status: "active",
    });

    return successResponse(c, updatedTenant);
  } catch (error) {
    return handleControllerError(c, error, "tenant activation");
  }
}

/**
 * Deactivate tenant
 */
export async function deactivateTenant(c: Context) {
  try {
    const tenantId = c.req.param("id");

    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return notFoundResponse(c, "Tenant not found");
    }

    const updatedTenant = await tenantService.updateTenant(tenantId, {
      status: "inactive",
    });

    return successResponse(c, updatedTenant);
  } catch (error) {
    return handleControllerError(c, error, "tenant deactivation");
  }
}

/**
 * Suspend tenant
 */
export async function suspendTenant(c: Context) {
  try {
    const tenantId = c.req.param("id");

    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return notFoundResponse(c, "Tenant not found");
    }

    const updatedTenant = await tenantService.updateTenant(tenantId, {
      status: "suspended",
    });

    return successResponse(c, updatedTenant);
  } catch (error) {
    return handleControllerError(c, error, "tenant suspension");
  }
}

/**
 * Get tenant usage metrics
 */
export async function getTenantUsageMetrics(c: Context) {
  try {
    const tenantId = c.req.param("id");
    const period = c.req.query("period") || "month"; // day, week, month, year

    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return notFoundResponse(c, "Tenant not found");
    }

    // Get usage metrics (placeholder - would need actual implementation)
    const metrics = {
      apiCalls: {
        total: 15000,
        byEndpoint: {
          "/api/users": 5000,
          "/api/projects": 4000,
          "/api/services": 3000,
          "/api/auth": 2000,
          "/api/files": 1000,
        },
      },
      storage: {
        total: 1024 * 1024 * 30, // 30 MB
        byType: {
          images: 1024 * 1024 * 15, // 15 MB
          documents: 1024 * 1024 * 10, // 10 MB
          other: 1024 * 1024 * 5, // 5 MB
        },
      },
      users: {
        total: 100,
        active: 75,
        newSignups: 10,
      },
      period,
    };

    return successResponse(c, metrics);
  } catch (error) {
    return handleControllerError(c, error, "tenant usage metrics");
  }
}

/**
 * Get tenant audit logs
 */
export async function getTenantAuditLogs(c: Context) {
  try {
    const tenantId = c.req.param("id");
    const page = parseInt(c.req.query("page") || "1", 10);
    const limit = parseInt(c.req.query("limit") || "20", 10);
    const eventType = c.req.query("eventType");
    const userId = c.req.query("userId");
    const startDate = c.req.query("startDate");
    const endDate = c.req.query("endDate");

    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return notFoundResponse(c, "Tenant not found");
    }

    // Get audit logs (placeholder - would need actual implementation)
    const logs = {
      items: [
        {
          id: "1",
          eventType: "user.login",
          userId: "user1",
          userName: "John Doe",
          timestamp: new Date().toISOString(),
          ipAddress: "192.168.1.1",
          userAgent: "Mozilla/5.0",
          metadata: { success: true },
        },
        {
          id: "2",
          eventType: "user.create",
          userId: "admin1",
          userName: "Admin User",
          timestamp: new Date().toISOString(),
          ipAddress: "192.168.1.2",
          userAgent: "Chrome/91.0",
          metadata: { newUserId: "user2" },
        },
      ],
      pagination: {
        page,
        limit,
        total: 100,
        totalPages: 5,
      },
      filters: {
        eventType,
        userId,
        startDate,
        endDate,
      },
    };

    return successResponse(c, logs);
  } catch (error) {
    return handleControllerError(c, error, "tenant audit logs");
  }
}

/**
 * Export tenant data
 */
export async function exportTenantData(c: Context) {
  try {
    const tenantId = c.req.param("id");
    const dataType = c.req.query("dataType") || "all"; // all, users, projects, etc.

    const tenant = await tenantService.getTenantById(tenantId);
    if (!tenant) {
      return notFoundResponse(c, "Tenant not found");
    }

    // Start export job (placeholder - would need actual implementation)
    const exportJob = {
      id: "123",
      status: "processing",
      tenantId,
      dataType,
      createdAt: new Date().toISOString(),
      estimatedCompletionTime: new Date(Date.now() + 60000).toISOString(), // 1 minute from now
    };

    return successResponse(c, exportJob);
  } catch (error) {
    return handleControllerError(c, error, "tenant data export");
  }
}
