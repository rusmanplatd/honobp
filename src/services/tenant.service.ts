import { db } from "../db";
import {
  tenants,
  roles,
  rolePermissions,
  permissions,
  userTenants,
  tenantFeatureFlags,
  users,
} from "../db/schema";
import { eq, and, sql, isNull, inArray, or, gte } from "drizzle-orm";
import type {
  Tenant,
  NewTenant,
} from "../db/schema";
import { logger } from "../utils/observability";

// Simple in-memory cache
const tenantCache = new Map<string, { data: Tenant; timestamp: number }>();
const domainCache = new Map<string, { data: Tenant; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Get all tenants
 */
export async function getAllTenants(
  includeInactive = false,
): Promise<Tenant[]> {
  if (includeInactive) {
    return await db.select().from(tenants);
  }
  return await db.select().from(tenants).where(eq(tenants.status, "active"));
}

/**
 * Get tenant by ID
 */
export async function getTenantById(id: string): Promise<Tenant | null> {
  try {
    // Check if ID is valid
    if (!id || typeof id !== "string" || id.length !== 26) {
      logger.error("Invalid tenant ID format", { id });
      return null;
    }

    // Check cache first
    const cachedTenant = tenantCache.get(id);
    if (cachedTenant && cachedTenant.timestamp > Date.now() - CACHE_TTL) {
      return cachedTenant.data;
    }

    const result = await db.select().from(tenants).where(eq(tenants.id, id));
    const tenant = result[0] || null;

    if (tenant) {
      // Update cache
      tenantCache.set(id, {
        data: tenant,
        timestamp: Date.now(),
      });
    }

    return tenant;
  } catch (error) {
    logger.error("Error getting tenant by ID", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      id,
    });
    return null;
  }
}

/**
 * Get tenant by domain
 */
export async function getTenantByDomain(
  domain: string,
): Promise<Tenant | null> {
  // Check cache first
  const cachedTenant = domainCache.get(domain);
  if (cachedTenant && cachedTenant.timestamp > Date.now() - CACHE_TTL) {
    return cachedTenant.data;
  }

  const result = await db
    .select()
    .from(tenants)
    .where(and(eq(tenants.domain, domain), eq(tenants.status, "active")));
  const tenant = result[0] || null;

  if (tenant) {
    // Update cache
    domainCache.set(domain, {
      data: tenant,
      timestamp: Date.now(),
    });
  }

  return tenant;
}

/**
 * Get tenant by name
 */
export async function getTenantByName(name: string): Promise<Tenant | null> {
  const result = await db
    .select()
    .from(tenants)
    .where(and(eq(tenants.name, name), eq(tenants.status, "active")));
  return result[0] || null;
}

/**
 * Create a new tenant
 */
export async function createTenant(data: NewTenant): Promise<Tenant | null> {
  try {
    // Prepare tenant data with default values if not provided
    const tenantData: NewTenant = {
      ...data,
      status: data.status || "active",
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Create tenant
    const result = await db.insert(tenants).values(tenantData).returning();

    if (!result || result.length === 0) {
      return null;
    }

    const tenant = result[0] || null;

    if (tenant) {
      // Clear domain cache
      if (tenant.domain) {
        domainCache.delete(tenant.domain);
      }
    }

    return tenant;
  } catch (error) {
    logger.error("Error creating tenant:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      data,
    });
    return null;
  }
}

/**
 * Update tenant
 */
export async function updateTenant(
  id: string,
  data: Partial<NewTenant>,
): Promise<Tenant | null> {
  try {
    // Check if tenant exists
    const existingTenant = await getTenantById(id);
    if (!existingTenant) {
      return null;
    }

    // Prepare update data
    const updateData: Partial<NewTenant> = {
      ...data,
      updatedAt: new Date(),
    };

    // Update tenant
    const result = await db
      .update(tenants)
      .set(updateData)
      .where(eq(tenants.id, id))
      .returning();

    if (!result || result.length === 0) {
      return null;
    }

    const updatedTenant = result[0] || null;

    if (updatedTenant) {
      // Clear cache
      tenantCache.delete(id);

      // If domain was updated, clear domain cache
      if (data.domain && existingTenant.domain !== data.domain) {
        domainCache.delete(existingTenant.domain);
        if (data.domain) {
          domainCache.delete(data.domain);
        }
      }
    }

    return updatedTenant;
  } catch (error) {
    logger.error("Error updating tenant:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      id,
      data,
    });
    return null;
  }
}

/**
 * Delete tenant
 */
export async function deleteTenant(id: string): Promise<boolean> {
  try {
    // Check if tenant exists
    const existingTenant = await getTenantById(id);
    if (!existingTenant) {
      return false;
    }

    // Delete tenant
    const result = await db.delete(tenants).where(eq(tenants.id, id));

    // Clear cache
    tenantCache.delete(id);
    if (existingTenant.domain) {
      domainCache.delete(existingTenant.domain);
    }

    return true;
  } catch (error) {
    logger.error("Error deleting tenant:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      id,
    });
    return false;
  }
}

/**
 * Get tenant settings
 */
export async function getTenantSettings(
  id: string,
): Promise<Record<string, any> | null> {
  try {
    const tenant = await getTenantById(id);
    if (!tenant) {
      return null;
    }

    // Parse settings JSON if it exists
    if (tenant.settings) {
      try {
        return JSON.parse(tenant.settings);
      } catch (parseError) {
        logger.warn("Failed to parse tenant settings JSON", {
          tenantId: id,
          settings: tenant.settings,
        });
        return {};
      }
    }

    return {};
  } catch (error) {
    logger.error("Error getting tenant settings:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      id,
    });
    return null;
  }
}

/**
 * Update tenant settings
 */
export async function updateTenantSettings(
  id: string,
  settings: Record<string, any>,
): Promise<Tenant | null> {
  try {
    const settingsJson = JSON.stringify(settings);
    
    return await updateTenant(id, {
      settings: settingsJson,
    });
  } catch (error) {
    logger.error("Error updating tenant settings:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      id,
      settings,
    });
    return null;
  }
}

/**
 * Get child tenants
 */
export async function getChildTenants(parentId: string): Promise<Tenant[]> {
  return await db.select().from(tenants).where(eq(tenants.parentId, parentId));
}

/**
 * Get tenant ancestors
 */
export async function getTenantAncestors(tenantId: string): Promise<Tenant[]> {
  const ancestors: Tenant[] = [];
  let currentTenant = await getTenantById(tenantId);

  while (currentTenant && currentTenant.parentId) {
    const parent = await getTenantById(currentTenant.parentId);
    if (parent) {
      ancestors.push(parent);
      currentTenant = parent;
    } else {
      break;
    }
  }

  return ancestors;
}

/**
 * Get tenant descendants
 */
export async function getTenantDescendants(
  tenantId: string,
): Promise<Tenant[]> {
  const descendants: Tenant[] = [];
  const children = await getChildTenants(tenantId);

  for (const child of children) {
    descendants.push(child);
    const childDescendants = await getTenantDescendants(child.id);
    descendants.push(...childDescendants);
  }

  return descendants;
}

/**
 * Get root tenants (tenants with no parent)
 */
export async function getRootTenants() {
  return await db.select().from(tenants).where(isNull(tenants.parentId));
}

/**
 * Increment usage count for a tenant
 */
export async function incrementUsageCount(id: string): Promise<void> {
  try {
    await db
      .update(tenants)
      .set({
        usageCount: sql`${tenants.usageCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, id));

    // Clear cache to ensure fresh data
    tenantCache.delete(id);
  } catch (error) {
    logger.error("Error incrementing usage count:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      id,
    });
  }
}

/**
 * Check if user has access to tenant
 */
export async function userHasAccessToTenant(
  userId: string,
  tenantId: string,
): Promise<boolean> {
  try {
    const result = await db
      .select()
      .from(userTenants)
      .where(and(eq(userTenants.userId, userId), eq(userTenants.tenantId, tenantId)))
      .limit(1);

    return result.length > 0;
  } catch (error) {
    logger.error("Error checking user tenant access:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId,
    });
    return false;
  }
}

/**
 * Add user to tenant
 */
export async function addUserToTenant(
  userId: string,
  tenantId: string,
  isPrimary: boolean = false,
): Promise<boolean> {
  try {
    // Check if association already exists
    const existing = await db
      .select()
      .from(userTenants)
      .where(and(eq(userTenants.userId, userId), eq(userTenants.tenantId, tenantId)))
      .limit(1);

    if (existing.length > 0) {
      return true; // Already associated
    }

    // Add user to tenant
    await db.insert(userTenants).values({
      userId,
      tenantId,
      isPrimary,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return true;
  } catch (error) {
    logger.error("Error adding user to tenant:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId,
      isPrimary,
    });
    return false;
  }
}

/**
 * Remove user from tenant
 */
export async function removeUserFromTenant(
  userId: string,
  tenantId: string,
): Promise<boolean> {
  try {
    const result = await db
      .delete(userTenants)
      .where(and(eq(userTenants.userId, userId), eq(userTenants.tenantId, tenantId)))
      .returning();

    return result.length > 0;
  } catch (error) {
    logger.error("Error removing user from tenant:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId,
    });
    return false;
  }
}

/**
 * Set user's primary tenant
 */
export async function setUserPrimaryTenant(
  userId: string,
  tenantId: string,
): Promise<boolean> {
  try {
    // First, unset all primary flags for this user
    await db
      .update(userTenants)
      .set({ isPrimary: false, updatedAt: new Date() })
      .where(eq(userTenants.userId, userId));

    // Then set the specified tenant as primary
    await db
      .update(userTenants)
      .set({ isPrimary: true, updatedAt: new Date() })
      .where(and(eq(userTenants.userId, userId), eq(userTenants.tenantId, tenantId)));

    return true;
  } catch (error) {
    logger.error("Error setting user primary tenant:", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId,
    });
    return false;
  }
}
