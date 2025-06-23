import { db } from '../db';
import { tenants, tenantRoleTemplates, roles, rolePermissions, permissions } from '../db/schema';
import { eq, and, ne, sql, isNull, inArray, or } from 'drizzle-orm';
import type { NewTenant, NewTenantRoleTemplate } from '../db/schema';
import { logger } from '../utils/observability';

// Simple in-memory cache
const tenantCache = new Map<number, any>();
const domainCache = new Map<string, any>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Get all tenants
 */
export async function getAllTenants(includeInactive = false) {
  if (includeInactive) {
    return await db.select().from(tenants);
  }
  return await db.select().from(tenants).where(eq(tenants.status, 'active'));
}

/**
 * Get tenant by ID
 */
export async function getTenantById(id: number) {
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
}

/**
 * Get tenant by domain
 */
export async function getTenantByDomain(domain: string) {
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
export async function getTenantByName(name: string) {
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
export async function createTenant(data: NewTenant) {
  const result = await db.insert(tenants).values(data).returning();
  const tenant = result[0];
  
  // Apply default role templates if tenant was created successfully
  if (tenant) {
    await applyDefaultRoleTemplates(tenant.id);
  }
  
  return tenant;
}

/**
 * Update tenant
 */
export async function updateTenant(id: number, data: Partial<NewTenant>) {
  const result = await db
    .update(tenants)
    .set({
      ...data,
      updatedAt: new Date()
    })
    .where(eq(tenants.id, id))
    .returning();
  
  // Clear cache
  tenantCache.delete(id);
  
  // If domain was updated, clear domain cache
  if (data.domain) {
    // Find old domain in cache and clear it
    for (const [key, value] of domainCache.entries()) {
      if (value.data && value.data.id === id) {
        domainCache.delete(key);
        break;
      }
    }
  }
  
  return result[0] || null;
}

/**
 * Delete tenant
 */
export async function deleteTenant(id: number) {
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
  
  // Delete tenant
  await db.delete(tenants).where(eq(tenants.id, id));
  
  // Clear cache
  tenantCache.delete(id);
  if (tenant.domain) {
    domainCache.delete(tenant.domain);
  }
  
  return true;
}

/**
 * Get tenant settings
 */
export async function getTenantSettings(id: number): Promise<Record<string, any> | null> {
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
export async function updateTenantSettings(id: number, settings: Record<string, any>) {
  // Get current settings
  const tenant = await getTenantById(id);
  if (!tenant) {
    return false;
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
export async function getChildTenants(parentId: number) {
  return await db
    .select()
    .from(tenants)
    .where(eq(tenants.parentId, parentId));
}

/**
 * Get tenant ancestors
 */
export async function getTenantAncestors(tenantId: number): Promise<any[]> {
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
export async function getTenantDescendants(tenantId: number): Promise<any[]> {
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
export async function getRoleTemplateById(id: number) {
  const result = await db.select().from(tenantRoleTemplates).where(eq(tenantRoleTemplates.id, id));
  return result[0] || null;
}

/**
 * Create a new role template
 */
export async function createRoleTemplate(data: Omit<NewTenantRoleTemplate, 'permissions'> & { permissions: string[] }) {
  const { permissions: permissionsList, ...templateData } = data;
  
  // Store permissions as JSON string
  const templateWithPermissions = {
    ...templateData,
    permissions: JSON.stringify(permissionsList)
  };
  
  const result = await db.insert(tenantRoleTemplates).values(templateWithPermissions).returning();
  return result[0];
}

/**
 * Update role template
 */
export async function updateRoleTemplate(id: number, data: Partial<Omit<NewTenantRoleTemplate, 'permissions'> & { permissions?: string[] }>) {
  const { permissions: permissionsList, ...templateData } = data;
  
  // Prepare update data
  const updateData: any = {
    ...templateData,
    updatedAt: new Date()
  };
  
  // If permissions are provided, store them as JSON string
  if (permissionsList) {
    updateData.permissions = JSON.stringify(permissionsList);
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
export async function deleteRoleTemplate(id: number) {
  await db.delete(tenantRoleTemplates).where(eq(tenantRoleTemplates.id, id));
  return true;
}

/**
 * Apply role template to tenant
 */
export async function applyRoleTemplate(tenantId: number, templateId: number) {
  // Get template
  const template = await getRoleTemplateById(templateId);
  if (!template) {
    throw new Error(`Role template with ID ${templateId} not found`);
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
  
  let roleId: number;
  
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
        tenantId: tenantId,
        isDefault: template.isDefault || false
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
        permissionId: perm.id
      });
    }
  }
  
  return true;
}

/**
 * Apply role template recursively to tenant and all descendants
 */
export async function applyRoleTemplateRecursively(tenantId: number, templateId: number) {
  // Apply to current tenant
  await applyRoleTemplate(tenantId, templateId);
  
  // Get child tenants
  const children = await getChildTenants(tenantId);
  
  // Apply to each child tenant
  for (const child of children) {
    // Only apply to children that inherit from parent
    if (child.inheritRoles) {
      await applyRoleTemplateRecursively(child.id, templateId);
    }
  }
  
  return true;
}

/**
 * Get inheritable role templates
 */
export async function getInheritableRoleTemplates() {
  return await db
    .select()
    .from(tenantRoleTemplates)
    .where(eq(tenantRoleTemplates.inheritable, true));
}

/**
 * Get inherited role templates for a tenant
 */
export async function getInheritedRoleTemplates(tenantId: number) {
  // Get tenant
  const tenant = await getTenantById(tenantId);
  if (!tenant) {
    return [];
  }
  
  // If tenant doesn't inherit roles or has no parent, return empty array
  if (!tenant.inheritRoles || !tenant.parentId) {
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
export async function applyDefaultRoleTemplates(tenantId: number) {
  // Get tenant
  const tenant = await getTenantById(tenantId);
  if (!tenant) {
    return false;
  }
  
  // Get default templates
  const defaultTemplates = await db
    .select()
    .from(tenantRoleTemplates)
    .where(eq(tenantRoleTemplates.isDefault, true));
  
  // Apply each default template
  for (const template of defaultTemplates) {
    await applyRoleTemplate(tenantId, template.id);
  }
  
  // If tenant inherits roles from parent, apply inherited templates
  if (tenant.inheritRoles && tenant.parentId) {
    const inheritedTemplates = await getInheritedRoleTemplates(tenant.parentId);
    
    for (const template of inheritedTemplates) {
      await applyRoleTemplate(tenantId, template.id);
    }
  }
  
  return true;
} 