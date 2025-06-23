import type { Context } from "hono";
import * as tenantService from "../services/tenant.service";
import { env } from "../config/env";
import { db } from '../db';
import { userTenants } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import { logger } from './observability';

/**
 * Get tenant ID from context
 */
export function getTenantId(c: Context): string | undefined {
  return c.get("tenantId");
}

/**
 * Get tenant from context
 */
export function getTenant(c: Context) {
  return c.get("tenant");
}

/**
 * Check if request is for a specific tenant
 */
export function isTenantSpecific(c: Context): boolean {
  return !!getTenantId(c);
}

/**
 * Get tenant domain from request
 */
export function getTenantDomain(c: Context): string {
  const host = c.req.header("host") || "";
  return host.split(":")[0] || ""; // Remove port if present
}

/**
 * Get default tenant domain
 */
export function getDefaultTenantDomain(): string {
  return env.DEFAULT_TENANT_DOMAIN || 'localhost';
}

/**
 * Get tenant-specific setting
 */
export async function getTenantSetting<T>(
  tenantId: string, 
  key: string, 
  defaultValue: T
): Promise<T> {
  try {
    const settings = await tenantService.getTenantSettings(tenantId);
    
    if (!settings || typeof settings !== "object") {
      return defaultValue;
    }
    
    return (settings as any)[key] ?? defaultValue;
  } catch (error) {
    logger.error(`Error getting tenant setting ${key}:`, { error, tenantId, key });
    return defaultValue;
  }
}

/**
 * Format tenant-specific resource name
 */
export function formatTenantResource(tenantId: string | undefined, resource: string): string {
  if (!tenantId) {
    return resource;
  }
  
  return `tenant:${tenantId}:${resource}`;
}

/**
 * Get tenant ID from resource name
 */
export function getTenantIdFromResource(resource: string): string | undefined {
  const match = resource.match(/^tenant:([a-zA-Z0-9]+):/);
  
  if (match && match[1]) {
    return match[1];
  }
  
  return undefined;
}

/**
 * Check if user belongs to tenant
 */
export async function userBelongsToTenant(userId: string, tenantId: string): Promise<boolean> {
  try {
    const result = await db
      .select()
      .from(userTenants)
      .where(
        and(
          eq(userTenants.userId, userId),
          eq(userTenants.tenantId, tenantId)
        )
      )
      .limit(1);
    
    return result.length > 0;
  } catch (error) {
    logger.error('Error checking if user belongs to tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId
    });
    return false;
  }
}

/**
 * Get user's primary tenant
 */
export async function getUserPrimaryTenant(userId: string): Promise<{ id: string } | null> {
  try {
    const result = await db
      .select({
        tenantId: userTenants.tenantId
      })
      .from(userTenants)
      .where(
        and(
          eq(userTenants.userId, userId),
          eq(userTenants.isPrimary, true)
        )
      )
      .limit(1);
    
    return result.length > 0 && result[0]?.tenantId ? { id: result[0].tenantId } : null;
  } catch (error) {
    logger.error('Error getting user primary tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId
    });
    return null;
  }
}

/**
 * Get all tenant IDs for a user
 */
export async function getUserTenantIds(userId: string): Promise<string[]> {
  try {
    const result = await db
      .select({ tenantId: userTenants.tenantId })
      .from(userTenants)
      .where(eq(userTenants.userId, userId));
    
    return result.map(row => row.tenantId);
  } catch (error) {
    logger.error('Error getting user tenant IDs', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId
    });
    return [];
  }
}

/**
 * Check if a feature is enabled for a tenant
 * @param c Context containing tenant information
 * @param featureName Name of the feature to check
 * @param defaultValue Default value if feature flag is not found
 * @returns Boolean indicating if the feature is enabled
 */
export function getTenantFeatureFlag(c: Context, featureName: string, defaultValue = false): boolean {
  try {
    const tenant = getTenant(c);
    if (!tenant) return defaultValue;
    
    // Parse tenant settings
    const settings = JSON.parse(tenant.settings || '{}');
    const features = settings.features || {};
    
    // Return feature flag value or default
    return features[featureName] !== undefined ? features[featureName] : defaultValue;
  } catch (error) {
    // If there's any error (e.g., JSON parsing), return default
    return defaultValue;
  }
}
