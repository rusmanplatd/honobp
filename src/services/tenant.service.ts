import { db } from '../db';
import { tenants, tenantRoleTemplates, roles, rolePermissions, permissions, userTenants, tenantFeatureFlags, tenantRoleTemplateMappings, users } from '../db/schema';
import { eq, and, ne, sql, isNull, inArray, or, gte } from 'drizzle-orm';
import type { Tenant, NewTenant, TenantRoleTemplate, NewTenantRoleTemplate } from '../db/schema';
import { logger } from '../utils/observability';

// Simple in-memory cache
const tenantCache = new Map<string, { data: Tenant, timestamp: number }>();
const domainCache = new Map<string, { data: Tenant, timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Get all tenants
 */
export async function getAllTenants(includeInactive = false): Promise<Tenant[]> {
  if (includeInactive) {
    return await db.select().from(tenants);
  }
  return await db.select().from(tenants).where(eq(tenants.status, 'active'));
}

/**
 * Get tenant by ID
 */
export async function getTenantById(id: string): Promise<Tenant | null> {
  try {
    // Check if ID is valid
    if (!id || typeof id !== 'string' || id.length !== 26) {
      logger.error('Invalid tenant ID format', { id });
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
        timestamp: Date.now()
      });
    }
    
    return tenant;
  } catch (error) {
    logger.error('Error getting tenant by ID', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      id
    });
    return null;
  }
}

/**
 * Get tenant by domain
 */
export async function getTenantByDomain(domain: string): Promise<Tenant | null> {
  // Check cache first
  const cachedTenant = domainCache.get(domain);
  if (cachedTenant && cachedTenant.timestamp > Date.now() - CACHE_TTL) {
    return cachedTenant.data;
  }

  const result = await db.select().from(tenants).where(
    and(
      eq(tenants.domain, domain),
      eq(tenants.status, 'active')
    )
  );
  const tenant = result[0] || null;
  
  if (tenant) {
    // Update cache
    domainCache.set(domain, {
      data: tenant,
      timestamp: Date.now()
    });
  }
  
  return tenant;
}

/**
 * Get tenant by name
 */
export async function getTenantByName(name: string): Promise<Tenant | null> {
  const result = await db.select().from(tenants).where(
    and(
      eq(tenants.name, name),
      eq(tenants.status, 'active')
    )
  );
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
      status: data.status || 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    
    // Create tenant
    const result = await db
      .insert(tenants)
      .values(tenantData)
      .returning();
    
    if (!result || result.length === 0) {
      return null;
    }
    
    const tenant = result[0];
    
    // Apply default role templates if tenant was created successfully
    await applyDefaultRoleTemplates(tenant.id);
    
    // Clear domain cache
    if (tenant.domain) {
      domainCache.delete(tenant.domain);
    }
    
    return tenant;
  } catch (error) {
    logger.error('Error creating tenant:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      data
    });
    return null;
  }
}

/**
 * Update tenant
 */
export async function updateTenant(id: string, data: Partial<NewTenant>): Promise<Tenant | null> {
  try {
    // Check if tenant exists
    const existingTenant = await getTenantById(id);
    if (!existingTenant) {
      return null;
    }
    
    // Prepare update data
    const updateData: Partial<NewTenant> = {
      ...data,
      updatedAt: new Date()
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
    
    const updatedTenant = result[0];
    
    // Clear cache
    tenantCache.delete(id);
    
    // If domain was updated, clear domain cache
    if (data.domain && existingTenant.domain !== data.domain) {
      domainCache.delete(existingTenant.domain);
      if (data.domain) {
        domainCache.delete(data.domain);
      }
    }
    
    return updatedTenant;
  } catch (error) {
    logger.error('Error updating tenant:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: id,
      data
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
    const tenant = await getTenantById(id);
    if (!tenant) {
      return false;
    }
    
    // Check if tenant has child tenants
    const childTenants = await getChildTenants(id);
    if (childTenants.length > 0) {
      throw new Error(`Cannot delete tenant with ${childTenants.length} child tenants`);
    }
    
    // Start a transaction to delete all related records
    await db.transaction(async (tx) => {
      // Delete tenant feature flags
      await tx
        .delete(tenantFeatureFlags)
        .where(eq(tenantFeatureFlags.tenantId, id));
      
      // Delete tenant role templates
      await tx
        .delete(tenantRoleTemplateMappings)
        .where(eq(tenantRoleTemplateMappings.tenantId, id));
      
      // Delete tenant permissions
      await tx
        .delete(permissions)
        .where(eq(permissions.tenantId, id));
      
      // Delete tenant roles
      await tx
        .delete(roles)
        .where(eq(roles.tenantId, id));
      
      // Delete tenant
      await tx
        .delete(tenants)
        .where(eq(tenants.id, id));
    });
    
    // Clear cache
    tenantCache.delete(id);
    if (tenant.domain) {
      domainCache.delete(tenant.domain);
    }
    
    return true;
  } catch (error) {
    logger.error('Error deleting tenant:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: id
    });
    
    if (error instanceof Error && error.message.includes('child tenants')) {
      throw error;
    }
    
    return false;
  }
}

/**
 * Get tenant settings
 */
export async function getTenantSettings(id: string): Promise<Record<string, any> | null> {
  const tenant = await getTenantById(id);
  if (!tenant) {
    return null;
  }
  
  try {
    // Parse settings
    const settings = JSON.parse(tenant.settings || '{}');
    
    // If tenant should inherit settings from parent and has a parent
    if (tenant.inheritSettings && tenant.parentId) {
      const parentSettings: Record<string, any> | null = await getTenantSettings(tenant.parentId);
      if (parentSettings) {
        // Merge parent settings with tenant settings (tenant settings take precedence)
        return { ...parentSettings, ...settings };
      }
    }
    
    return settings;
  } catch (error) {
    logger.error('Error parsing tenant settings', { error, tenantId: id });
    return {};
  }
}

/**
 * Update tenant settings
 */
export async function updateTenantSettings(id: string, settings: Record<string, any>): Promise<Tenant | null> {
  // Get current settings
  const tenant = await getTenantById(id);
  if (!tenant) {
    return null;
  }
  
  let currentSettings = {};
  try {
    currentSettings = JSON.parse(tenant.settings || '{}');
  } catch (error) {
    logger.error('Error parsing current tenant settings', { error, tenantId: id });
  }
  
  // Merge new settings with current settings
  const mergedSettings = { ...currentSettings, ...settings };
  
  // Update tenant
  const result = await db
    .update(tenants)
    .set({
      settings: JSON.stringify(mergedSettings),
      updatedAt: new Date()
    })
    .where(eq(tenants.id, id))
    .returning();
  
  // Clear cache
  tenantCache.delete(id);
  
  return result[0] || null;
}

/**
 * Get child tenants
 */
export async function getChildTenants(parentId: string): Promise<Tenant[]> {
  return await db
    .select()
    .from(tenants)
    .where(eq(tenants.parentId, parentId));
}

/**
 * Get tenant ancestors
 */
export async function getTenantAncestors(tenantId: string): Promise<Tenant[]> {
  const tenant = await getTenantById(tenantId);
  if (!tenant || !tenant.parentId) {
    return [];
  }
  
  const parent = await getTenantById(tenant.parentId);
  if (!parent) {
    return [];
  }
  
  const ancestors = await getTenantAncestors(parent.id);
  return [parent, ...ancestors];
}

/**
 * Get tenant descendants
 */
export async function getTenantDescendants(tenantId: string): Promise<Tenant[]> {
  const children = await getChildTenants(tenantId);
  if (children.length === 0) {
    return [];
  }
  
  const descendants = [];
  for (const child of children) {
    descendants.push(child);
    const childDescendants = await getTenantDescendants(child.id);
    descendants.push(...childDescendants);
  }
  
  return descendants;
}

/**
 * Get root tenants
 */
export async function getRootTenants() {
  return await db
    .select()
    .from(tenants)
    .where(
      and(
        isNull(tenants.parentId),
        eq(tenants.status, 'active')
      )
    );
}

/**
 * Get all role templates
 */
export async function getAllRoleTemplates() {
  return await db.select().from(tenantRoleTemplates);
}

/**
 * Get role template by ID
 */
export async function getRoleTemplateById(id: string) {
  const result = await db.select().from(tenantRoleTemplates).where(eq(tenantRoleTemplates.id, id));
  return result[0] || null;
}

/**
 * Create a new role template
 */
export async function createRoleTemplate(data: Omit<NewTenantRoleTemplate, 'permissions'> & { permissions: string[] }) {
  // Create template
  const templateData: NewTenantRoleTemplate = {
    name: data.name,
    description: data.description,
    permissions: JSON.stringify(data.permissions),
    isDefault: data.isDefault || false,
    isInheritable: data.isInheritable || false,
    tenantId: data.tenantId
  };
  
  const result = await db.insert(tenantRoleTemplates).values(templateData).returning();
  return result[0] || null;
}

/**
 * Update role template
 */
export async function updateRoleTemplate(id: string, data: Partial<Omit<NewTenantRoleTemplate, 'permissions'> & { permissions?: string[] }>) {
  // Prepare update data
  const updateData: Partial<NewTenantRoleTemplate> = {
    ...data,
    updatedAt: new Date()
  };
  
  // Handle permissions update
  if (data.permissions) {
    updateData.permissions = JSON.stringify(data.permissions);
  }
  
  const result = await db
    .update(tenantRoleTemplates)
    .set(updateData)
    .where(eq(tenantRoleTemplates.id, id))
    .returning();
  
  return result[0] || null;
}

/**
 * Delete role template
 */
export async function deleteRoleTemplate(id: string) {
  await db.delete(tenantRoleTemplates).where(eq(tenantRoleTemplates.id, id));
  return true;
}

/**
 * Apply role template to tenant
 */
export async function applyRoleTemplate(tenantId: string, templateId: string) {
  // Get template
  const template = await getRoleTemplateById(templateId);
  if (!template) {
    return false;
  }
  
  // Parse permissions
  let permissionsList: string[] = [];
  try {
    permissionsList = JSON.parse(template.permissions as string || '[]');
  } catch (error) {
    logger.error('Error parsing template permissions', { error, templateId });
  }
  
  // Check if role already exists for this tenant
  const existingRole = await db
    .select()
    .from(roles)
    .where(
      and(
        eq(roles.tenantId, tenantId),
        eq(roles.name, template.name)
      )
    );
  
  let roleId: string;
  
  if (existingRole.length > 0) {
    // Update existing role
    roleId = existingRole[0].id;
    
    await db
      .update(roles)
      .set({
        description: template.description,
        updatedAt: new Date()
      })
      .where(eq(roles.id, roleId));
    
    // Delete existing permissions
    await db.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
  } else {
    // Create new role
    const result = await db
      .insert(roles)
      .values({
        name: template.name,
        description: template.description,
        tenantId: tenantId
      })
      .returning();
    
    if (result.length === 0) {
      throw new Error('Failed to create role');
    }
    
    roleId = result[0].id;
  }
  
  // Add permissions to role
  if (permissionsList.length > 0) {
    // Get permission IDs
    const permissionRecords = await db
      .select()
      .from(permissions)
      .where(inArray(permissions.name, permissionsList));
    
    // Create role permissions
    for (const perm of permissionRecords) {
      await db.insert(rolePermissions).values({
        roleId,
        permissionId: perm.id,
        tenantId
      });
    }
  }
  
  return true;
}

/**
 * Apply role template recursively to tenant and all descendants
 */
export async function applyRoleTemplateRecursively(tenantId: string, templateId: string) {
  // Apply to current tenant
  await applyRoleTemplate(tenantId, templateId);
  
  // Get child tenants
  const children = await getChildTenants(tenantId);
  
  // Apply to each child tenant
  for (const child of children) {
    // Only apply to children that inherit from parent
    if (child.inheritSettings) {
      await applyRoleTemplateRecursively(child.id, templateId);
    }
  }
  
  return true;
}

/**
 * Get inheritable role templates
 */
export async function getInheritableRoleTemplates(): Promise<TenantRoleTemplate[]> {
  return await db
    .select()
    .from(tenantRoleTemplates)
    .where(eq(tenantRoleTemplates.isInheritable, true));
}

/**
 * Get inherited role templates for a tenant
 */
export async function getInheritedRoleTemplates(tenantId: string): Promise<TenantRoleTemplate[]> {
  // Get tenant
  const tenant = await getTenantById(tenantId);
  if (!tenant) {
    return [];
  }
  
  // If tenant doesn't inherit settings or has no parent, return empty array
  if (!tenant.inheritSettings || !tenant.parentId) {
    return [];
  }
  
  // Get inheritable templates
  const inheritableTemplates = await getInheritableRoleTemplates();
  
  // Get parent's templates
  const parentTemplates = await getInheritedRoleTemplates(tenant.parentId);
  
  // Combine and deduplicate templates
  const allTemplates = [...inheritableTemplates, ...parentTemplates];
  const uniqueTemplates = allTemplates.filter((template, index, self) =>
    index === self.findIndex(t => t.id === template.id)
  );
  
  return uniqueTemplates;
}

/**
 * Apply default role templates to a tenant
 */
export async function applyDefaultRoleTemplates(tenantId: string): Promise<void> {
  try {
    // Get default role templates
    const defaultTemplates = await db
      .select()
      .from(tenantRoleTemplates)
      .where(eq(tenantRoleTemplates.isDefault, true));
    
    if (defaultTemplates.length === 0) {
      return;
    }
    
    // Apply each default template
    for (const template of defaultTemplates) {
      // Check if template is already applied
      const existingMapping = await db
        .select()
        .from(tenantRoleTemplateMappings)
        .where(
          and(
            eq(tenantRoleTemplateMappings.tenantId, tenantId),
            eq(tenantRoleTemplateMappings.templateId, template.id)
          )
        )
        .limit(1);
      
      if (existingMapping.length === 0) {
        // Apply template
        await db.insert(tenantRoleTemplateMappings).values({
          tenantId,
          templateId: template.id
        });
        
        // Create roles from template
        await applyRoleTemplate(tenantId, template.id);
      }
    }
  } catch (error) {
    logger.error('Error applying default role templates:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId
    });
  }
}

/**
 * Increment tenant usage count
 */
export async function incrementUsageCount(id: string): Promise<void> {
  try {
    await db
      .update(tenants)
      .set({
        usageCount: sql`${tenants.usageCount} + 1`,
        lastActivityAt: new Date(),
        updatedAt: new Date()
      })
      .where(eq(tenants.id, id));
    
    // Clear cache to ensure fresh data on next fetch
    tenantCache.delete(id);
  } catch (error) {
    logger.error('Error incrementing tenant usage count', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId: id
    });
  }
}

/**
 * Check if user has access to tenant
 */
export async function userHasAccessToTenant(userId: string, tenantId: string): Promise<boolean> {
  const result = await db
    .select()
    .from(userTenants)
    .where(
      and(
        eq(userTenants.userId, userId),
        eq(userTenants.tenantId, tenantId)
      )
    );
  
  return result.length > 0;
}

/**
 * Add user to tenant
 */
export async function addUserToTenant(userId: string, tenantId: string, isPrimary: boolean = false): Promise<boolean> {
  try {
    // Check if user is already in tenant
    const existing = await db
      .select()
      .from(userTenants)
      .where(
        and(
          eq(userTenants.userId, userId),
          eq(userTenants.tenantId, tenantId)
        )
      );
    
    if (existing.length > 0) {
      // Update existing record if isPrimary is changing
      if (existing[0].isPrimary !== isPrimary) {
        await db
          .update(userTenants)
          .set({ isPrimary })
          .where(
            and(
              eq(userTenants.userId, userId),
              eq(userTenants.tenantId, tenantId)
            )
          );
      }
      return true;
    }
    
    // If making this tenant primary, unset any existing primary tenant
    if (isPrimary) {
      await db
        .update(userTenants)
        .set({ isPrimary: false })
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.isPrimary, true)
          )
        );
    }
    
    // Insert new record
    await db
      .insert(userTenants)
      .values({
        userId,
        tenantId,
        isPrimary,
        status: 'active',
        createdAt: new Date(),
        updatedAt: new Date()
      });
    
    return true;
  } catch (error) {
    logger.error('Error adding user to tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId
    });
    return false;
  }
}

/**
 * Remove user from tenant
 */
export async function removeUserFromTenant(userId: string, tenantId: string): Promise<boolean> {
  try {
    await db
      .delete(userTenants)
      .where(
        and(
          eq(userTenants.userId, userId),
          eq(userTenants.tenantId, tenantId)
        )
      );
    
    return true;
  } catch (error) {
    logger.error('Error removing user from tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId
    });
    return false;
  }
}

/**
 * Set user's primary tenant
 */
export async function setUserPrimaryTenant(userId: string, tenantId: string): Promise<boolean> {
  try {
    // First, unset any existing primary tenant
    await db
      .update(userTenants)
      .set({ isPrimary: false })
      .where(
        and(
          eq(userTenants.userId, userId),
          eq(userTenants.isPrimary, true)
        )
      );
    
    // Check if user is in the tenant
    const existing = await db
      .select()
      .from(userTenants)
      .where(
        and(
          eq(userTenants.userId, userId),
          eq(userTenants.tenantId, tenantId)
        )
      );
    
    if (existing.length > 0) {
      // Update existing record
      await db
        .update(userTenants)
        .set({ isPrimary: true })
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId)
          )
        );
    } else {
      // Add user to tenant as primary
      await addUserToTenant(userId, tenantId, true);
    }
    
    return true;
  } catch (error) {
    logger.error('Error setting primary tenant', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      tenantId
    });
    return false;
  }
}

/**
 * Get comprehensive tenant analytics
 */
export async function getTenantAnalytics(tenantId: string): Promise<{
  userCount: number;
  activeUserCount: number;
  roleCount: number;
  permissionCount: number;
  usageStats: {
    dailyActiveUsers: number;
    weeklyActiveUsers: number;
    monthlyActiveUsers: number;
    totalRequests: number;
    averageResponseTime: number;
  };
  featureUsage: Record<string, number>;
  hierarchyStats: {
    childTenants: number;
    totalDescendants: number;
    inheritanceEnabled: boolean;
  };
  securityMetrics: {
    failedLoginAttempts: number;
    lockedUsers: number;
    mfaEnabledUsers: number;
    lastSecurityIncident?: Date;
  };
  resourceUsage: {
    storageUsed: number;
    apiCallsThisMonth: number;
    bandwidthUsed: number;
    quotaUtilization: number;
  };
} | null> {
  try {
    const tenant = await getTenantById(tenantId);
    if (!tenant) {
      return null;
    }

    // Get basic counts
    const [userCountResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(userTenants)
      .where(eq(userTenants.tenantId, tenantId));

    const [activeUserCountResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(userTenants)
      .innerJoin(users, eq(userTenants.userId, users.id))
      .where(
        and(
          eq(userTenants.tenantId, tenantId),
          eq(users.active, true)
        )
      );

    const [roleCountResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(roles)
      .where(eq(roles.tenantId, tenantId));

    const [permissionCountResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(permissions)
      .where(eq(permissions.tenantId, tenantId));

    // Get activity metrics
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [dailyActiveResult] = await db
      .select({ count: sql<number>`count(distinct ${userTenants.userId})` })
      .from(userTenants)
      .innerJoin(users, eq(userTenants.userId, users.id))
      .where(
        and(
          eq(userTenants.tenantId, tenantId),
          gte(users.lastActiveAt, oneDayAgo)
        )
      );

    const [weeklyActiveResult] = await db
      .select({ count: sql<number>`count(distinct ${userTenants.userId})` })
      .from(userTenants)
      .innerJoin(users, eq(userTenants.userId, users.id))
      .where(
        and(
          eq(userTenants.tenantId, tenantId),
          gte(users.lastActiveAt, oneWeekAgo)
        )
      );

    const [monthlyActiveResult] = await db
      .select({ count: sql<number>`count(distinct ${userTenants.userId})` })
      .from(userTenants)
      .innerJoin(users, eq(userTenants.userId, users.id))
      .where(
        and(
          eq(userTenants.tenantId, tenantId),
          gte(users.lastActiveAt, oneMonthAgo)
        )
      );

    // Get feature usage
    const featureFlags = await db
      .select()
      .from(tenantFeatureFlags)
      .where(eq(tenantFeatureFlags.tenantId, tenantId));

    const featureUsage: Record<string, number> = {};
    featureFlags.forEach(flag => {
      featureUsage[flag.featureKey] = flag.enabled ? 1 : 0;
    });

    // Get hierarchy stats
    const childTenants = await getChildTenants(tenantId);
    const descendants = await getTenantDescendants(tenantId);

    // Get security metrics
    const [failedLoginResult] = await db
      .select({ count: sql<number>`sum(${users.failedLoginAttempts})` })
      .from(userTenants)
      .innerJoin(users, eq(userTenants.userId, users.id))
      .where(eq(userTenants.tenantId, tenantId));

    const [lockedUsersResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(userTenants)
      .innerJoin(users, eq(userTenants.userId, users.id))
      .where(
        and(
          eq(userTenants.tenantId, tenantId),
          sql`${users.lockedUntil} > NOW()`
        )
      );

    return {
      userCount: userCountResult?.count || 0,
      activeUserCount: activeUserCountResult?.count || 0,
      roleCount: roleCountResult?.count || 0,
      permissionCount: permissionCountResult?.count || 0,
      usageStats: {
        dailyActiveUsers: dailyActiveResult?.count || 0,
        weeklyActiveUsers: weeklyActiveResult?.count || 0,
        monthlyActiveUsers: monthlyActiveResult?.count || 0,
        totalRequests: tenant?.usageCount || 0,
        averageResponseTime: 0, // Would need to implement metrics collection
      },
      featureUsage,
      hierarchyStats: {
        childTenants: childTenants.length,
        totalDescendants: descendants.length,
        inheritanceEnabled: tenant?.inheritSettings || false,
      },
      securityMetrics: {
        failedLoginAttempts: failedLoginResult?.count || 0,
        lockedUsers: lockedUsersResult?.count || 0,
        mfaEnabledUsers: 0, // Would need MFA implementation
      },
      resourceUsage: {
        storageUsed: 0, // Would need storage tracking
        apiCallsThisMonth: tenant?.usageCount || 0,
        bandwidthUsed: 0, // Would need bandwidth tracking
        quotaUtilization: tenant?.usageQuota ? 
          ((tenant?.usageCount || 0) / tenant.usageQuota) * 100 : 0,
      },
    };
  } catch (error) {
    logger.error('Error getting tenant analytics:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId
    });
    return null;
  }
}

/**
 * Bulk create tenants with validation and error handling
 */
export async function bulkCreateTenants(
  tenantsData: Array<Omit<NewTenant, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<{
  success: Tenant[];
  failed: Array<{ data: any; error: string }>;
}> {
  const success: Tenant[] = [];
  const failed: Array<{ data: any; error: string }> = [];

  for (const tenantData of tenantsData) {
    try {
      // Validate required fields
      if (!tenantData.name || !tenantData.domain) {
        failed.push({
          data: tenantData,
          error: 'Name and domain are required'
        });
        continue;
      }

      // Check if domain already exists
      const existingTenant = await getTenantByDomain(tenantData.domain);
      if (existingTenant) {
        failed.push({
          data: tenantData,
          error: `Domain ${tenantData.domain} already exists`
        });
        continue;
      }

      const tenant = await createTenant(tenantData);
      if (tenant) {
        success.push(tenant);
      } else {
        failed.push({
          data: tenantData,
          error: 'Failed to create tenant'
        });
      }
    } catch (error) {
      failed.push({
        data: tenantData,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  return { success, failed };
}

/**
 * Archive a tenant (soft delete with data preservation)
 */
export async function archiveTenant(tenantId: string, archiveReason?: string): Promise<boolean> {
  try {
    const tenant = await getTenantById(tenantId);
    if (!tenant) {
      return false;
    }

    // Update tenant status to archived
    const updatedTenant = await updateTenant(tenantId, {
      status: 'archived',
      metadata: {
        ...tenant.metadata,
        archivedAt: new Date().toISOString(),
        archiveReason: archiveReason || 'Manual archive',
        originalStatus: tenant.status
      }
    });

    if (updatedTenant) {
      // Deactivate all users in this tenant
      const tenantUsers = await db
        .select({ userId: userTenants.userId })
        .from(userTenants)
        .where(eq(userTenants.tenantId, tenantId));

      for (const { userId } of tenantUsers) {
        await db
          .update(users)
          .set({ 
            active: false,
            updatedAt: new Date()
          })
          .where(eq(users.id, userId));
      }

      logger.info('Tenant archived successfully', {
        tenantId,
        archiveReason,
        userCount: tenantUsers.length
      });

      return true;
    }

    return false;
  } catch (error) {
    logger.error('Error archiving tenant:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId,
      archiveReason
    });
    return false;
  }
}

/**
 * Restore an archived tenant
 */
export async function restoreTenant(tenantId: string): Promise<boolean> {
  try {
    const tenant = await getTenantById(tenantId);
    if (!tenant || tenant.status !== 'archived') {
      return false;
    }

    // Get original status from metadata
    const originalStatus = (tenant.metadata as any)?.['originalStatus'] || 'active';

    // Restore tenant status
    const updatedTenant = await updateTenant(tenantId, {
      status: originalStatus,
      metadata: {
        ...tenant.metadata,
        restoredAt: new Date().toISOString(),
        archivedAt: undefined,
        archiveReason: undefined,
        originalStatus: undefined
      }
    });

    if (updatedTenant) {
      // Reactivate users in this tenant (they can choose to deactivate individually)
      const tenantUsers = await db
        .select({ userId: userTenants.userId })
        .from(userTenants)
        .where(eq(userTenants.tenantId, tenantId));

      for (const { userId } of tenantUsers) {
        await db
          .update(users)
          .set({ 
            active: true,
            updatedAt: new Date()
          })
          .where(eq(users.id, userId));
      }

      logger.info('Tenant restored successfully', {
        tenantId,
        originalStatus,
        userCount: tenantUsers.length
      });

      return true;
    }

    return false;
  } catch (error) {
    logger.error('Error restoring tenant:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId
    });
    return false;
  }
}

/**
 * Clone a tenant with all its configurations
 */
/**
 * Get tenant rate limits - placeholder implementation
 */
export async function getTenantRateLimits(tenantId: string): Promise<Record<string, any>> {
  // Get tenant settings which may contain rate limits
  const tenant = await getTenantById(tenantId);
  if (!tenant) {
    return {};
  }
  
  // Parse settings to extract rate limits
  let settings = {};
  if (tenant.settings) {
    try {
      settings = JSON.parse(tenant.settings);
    } catch (error) {
      logger.error('Failed to parse tenant settings:', { error, tenantId });
    }
  }
  
  // Return rate limits from settings or default values
  return {
    requestsPerMinute: (settings as any).rateLimits?.requestsPerMinute || 1000,
    requestsPerHour: (settings as any).rateLimits?.requestsPerHour || 10000,
    requestsPerDay: (settings as any).rateLimits?.requestsPerDay || 100000,
    ...(settings as any).rateLimits
  };
}

export async function cloneTenant(
  sourceTenantId: string,
  newTenantData: { name: string; domain: string; settings?: string }
): Promise<Tenant | null> {
  try {
    const sourceTenant = await getTenantById(sourceTenantId);
    if (!sourceTenant) {
      throw new Error('Source tenant not found');
    }

    // Check if new domain already exists
    const existingTenant = await getTenantByDomain(newTenantData.domain);
    if (existingTenant) {
      throw new Error('Domain already exists');
    }

    // Create new tenant with source tenant's configuration
    const newTenant = await createTenant({
      name: newTenantData.name,
      domain: newTenantData.domain,
      settings: newTenantData.settings || sourceTenant.settings,
      metadata: {
        ...sourceTenant.metadata,
        clonedFrom: sourceTenantId,
        clonedAt: new Date().toISOString()
      },
      branding: sourceTenant.branding,
      usageQuota: sourceTenant.usageQuota,
      tier: sourceTenant.tier,
      plan: sourceTenant.plan,
      industry: sourceTenant.industry,
      size: sourceTenant.size,
      region: sourceTenant.region
    });

    if (!newTenant) {
      throw new Error('Failed to create cloned tenant');
    }

    // Clone roles
    const sourceRoles = await db
      .select()
      .from(roles)
      .where(eq(roles.tenantId, sourceTenantId));

    const roleMapping: Record<string, string> = {};

    for (const sourceRole of sourceRoles) {
      const newRole = await db
        .insert(roles)
        .values({
          name: sourceRole.name,
          description: sourceRole.description,
          tenantId: newTenant.id
        })
        .returning();

      if (newRole.length > 0) {
        roleMapping[sourceRole.id] = newRole[0].id;
      }
    }

    // Clone permissions
    const sourcePermissions = await db
      .select()
      .from(permissions)
      .where(eq(permissions.tenantId, sourceTenantId));

    const permissionMapping: Record<string, string> = {};

    for (const sourcePermission of sourcePermissions) {
      const newPermission = await db
        .insert(permissions)
        .values({
          name: sourcePermission.name,
          description: sourcePermission.description,
          tenantId: newTenant.id
        })
        .returning();

      if (newPermission.length > 0) {
        permissionMapping[sourcePermission.id] = newPermission[0].id;
      }
    }

    // Clone role-permission assignments
    const sourceRolePermissions = await db
      .select()
      .from(rolePermissions)
      .where(eq(rolePermissions.tenantId, sourceTenantId));

    for (const rolePermission of sourceRolePermissions) {
      const newRoleId = roleMapping[rolePermission.roleId];
      const newPermissionId = permissionMapping[rolePermission.permissionId];

      if (newRoleId && newPermissionId) {
        await db.insert(rolePermissions).values({
          tenantId: newTenant.id,
          roleId: newRoleId,
          permissionId: newPermissionId
        });
      }
    }

    // Clone feature flags
    const sourceFeatureFlags = await db
      .select()
      .from(tenantFeatureFlags)
      .where(eq(tenantFeatureFlags.tenantId, sourceTenantId));

    for (const featureFlag of sourceFeatureFlags) {
      await db.insert(tenantFeatureFlags).values({
        tenantId: newTenant.id,
        featureKey: featureFlag.featureKey,
        enabled: featureFlag.enabled,
        config: featureFlag.config
      });
    }

    logger.info('Tenant cloned successfully', {
      sourceTenantId,
      newTenantId: newTenant.id,
      newTenantName: newTenant.name
    });

    return newTenant;
  } catch (error) {
    logger.error('Error cloning tenant:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      sourceTenantId,
      newTenantData
    });
    return null;
  }
} 