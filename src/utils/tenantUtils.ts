import type { Context } from "hono";
import { TenantService } from "../services/tenant.service";
import { env } from "../config/env";

const tenantService = new TenantService();

/**
 * Get tenant ID from context
 */
export function getTenantId(c: Context): number | undefined {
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
  return env.DEFAULT_TENANT_DOMAIN;
}

/**
 * Get tenant-specific setting
 */
export async function getTenantSetting<T>(
  tenantId: number, 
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
    console.error(`Error getting tenant setting ${key}:`, error);
    return defaultValue;
  }
}

/**
 * Format tenant-specific resource name
 */
export function formatTenantResource(tenantId: number | undefined, resource: string): string {
  if (!tenantId) {
    return resource;
  }
  
  return `tenant:${tenantId}:${resource}`;
}

/**
 * Get tenant ID from resource name
 */
export function getTenantIdFromResource(resource: string): number | undefined {
  const match = resource.match(/^tenant:(\d+):/);
  
  if (match && match[1]) {
    return parseInt(match[1]);
  }
  
  return undefined;
}

/**
 * Check if user belongs to tenant
 */
export function userBelongsToTenant(user: { tenantId: number | null }, tenantId: number): boolean {
  return user.tenantId === tenantId;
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
