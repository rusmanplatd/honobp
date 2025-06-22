import { db } from '../db';
import { tenants, tenantRoleTemplates, roles, rolePermissions, permissions } from '../db/schema';
import { eq, and, ne, sql, isNull, inArray, or } from 'drizzle-orm';
import type { NewTenant, NewTenantRoleTemplate } from '../db/schema';
import { logger } from '../utils/observability';

// Simple in-memory cache
const tenantCache = new Map<number, any>();
const domainCache = new Map<string, any>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export class TenantService {
  /**
   * Get all tenants
   */
  async getAllTenants(includeInactive = false) {
    if (includeInactive) {
      return await db.select().from(tenants);
    }
    return await db.select().from(tenants).where(eq(tenants.status, 'active'));
  }

  /**
   * Get tenant by ID
   */
  async getTenantById(id: number) {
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
  async getTenantByDomain(domain: string) {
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
  async getTenantByName(name: string) {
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
  async createTenant(data: NewTenant) {
    const result = await db.insert(tenants).values(data).returning();
    const tenant = result[0];
    
    // Apply default role templates if tenant was created successfully
    if (tenant) {
      await this.applyDefaultRoleTemplates(tenant.id);
    }
    
    return tenant;
  }

  /**
   * Update tenant
   */
  async updateTenant(id: number, data: Partial<NewTenant>) {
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
        if (value.data.id === id) {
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
  async deleteTenant(id: number) {
    // Check if tenant exists
    const tenant = await this.getTenantById(id);
    if (!tenant) {
      return false;
    }
    
    // Check if tenant has child tenants
    const childTenants = await this.getChildTenants(id);
    if (childTenants.length > 0) {
      throw new Error(`Cannot delete tenant with ${childTenants.length} child tenants`);
    }
    
    // Delete tenant
    await db.delete(tenants).where(eq(tenants.id, id));
    
    // Clear cache
    tenantCache.delete(id);
    domainCache.delete(tenant.domain);
    
    return true;
  }

  /**
   * Get tenant settings
   */
  async getTenantSettings(id: number) {
    const tenant = await this.getTenantById(id);
    if (!tenant) {
      return null;
    }
    
    try {
      // Parse settings
      const settings = JSON.parse(tenant.settings || '{}');
      
      // If tenant should inherit settings from parent and has a parent
      if (tenant.inheritSettings && tenant.parentId) {
        const parentSettings = await this.getTenantSettings(tenant.parentId);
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
  async updateTenantSettings(id: number, settings: Record<string, any>) {
    // Get current settings
    const tenant = await this.getTenantById(id);
    if (!tenant) {
      return false;
    }
    
    let currentSettings = {};
    try {
      currentSettings = JSON.parse(tenant.settings || '{}');
    } catch (error) {
      // If settings are invalid JSON, start with empty object
      currentSettings = {};
    }
    
    // Merge new settings with current settings
    const updatedSettings = {
      ...currentSettings,
      ...settings
    };
    
    // Update tenant
    await this.updateTenant(id, {
      settings: JSON.stringify(updatedSettings)
    });
    
    return true;
  }

  /**
   * Get child tenants
   */
  async getChildTenants(parentId: number) {
    return await db
      .select()
      .from(tenants)
      .where(
        and(
          eq(tenants.parentId, parentId),
          eq(tenants.status, 'active')
        )
      );
  }

  /**
   * Get tenant hierarchy (ancestors)
   */
  async getTenantAncestors(tenantId: number): Promise<any[]> {
    const tenant = await this.getTenantById(tenantId);
    if (!tenant || !tenant.parentId) {
      return [];
    }
    
    const parent = await this.getTenantById(tenant.parentId);
    if (!parent) {
      return [];
    }
    
    const ancestors = await this.getTenantAncestors(parent.id);
    return [parent, ...ancestors];
  }

  /**
   * Get tenant hierarchy (descendants)
   */
  async getTenantDescendants(tenantId: number): Promise<any[]> {
    const children = await this.getChildTenants(tenantId);
    
    const descendants = [...children];
    
    for (const child of children) {
      const childDescendants = await this.getTenantDescendants(child.id);
      descendants.push(...childDescendants);
    }
    
    return descendants;
  }

  /**
   * Get root tenants (tenants without parents)
   */
  async getRootTenants() {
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
  async getAllRoleTemplates() {
    return await db.select().from(tenantRoleTemplates);
  }

  /**
   * Get role template by ID
   */
  async getRoleTemplateById(id: number) {
    const result = await db.select().from(tenantRoleTemplates).where(eq(tenantRoleTemplates.id, id));
    return result[0] || null;
  }

  /**
   * Create a new role template
   */
  async createRoleTemplate(data: Omit<NewTenantRoleTemplate, 'permissions'> & { permissions: string[] }) {
    // Convert permissions array to JSON string
    const templateData = {
      ...data,
      permissions: JSON.stringify(data.permissions),
      isInheritable: data.isInheritable ?? false
    };

    const result = await db.insert(tenantRoleTemplates).values(templateData).returning();
    return result[0];
  }

  /**
   * Update role template
   */
  async updateRoleTemplate(id: number, data: Partial<Omit<NewTenantRoleTemplate, 'permissions'> & { permissions?: string[] }>) {
    const updateData: any = { ...data };
    
    // Convert permissions array to JSON string if provided
    if (data.permissions) {
      updateData.permissions = JSON.stringify(data.permissions);
    }
    
    updateData.updatedAt = new Date();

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
  async deleteRoleTemplate(id: number) {
    await db.delete(tenantRoleTemplates).where(eq(tenantRoleTemplates.id, id));
    return true;
  }

  /**
   * Apply role template to tenant
   */
  async applyRoleTemplate(tenantId: number, templateId: number) {
    // Get template
    const template = await this.getRoleTemplateById(templateId);
    if (!template) {
      return false;
    }
    
    // Create role
    const role = await db.insert(roles).values({
      name: template.name,
      description: template.description,
      tenantId: tenantId,
    }).returning().then(rows => rows[0]);
    
    if (role) {
      // Parse permissions
      let permissionNames: string[] = [];
      try {
        permissionNames = JSON.parse(template.permissions as string);
      } catch (error) {
        logger.error('Error parsing role template permissions', { error, templateId: template.id });
        return false;
      }
      
      // Get permission IDs
      const permissionsList = await db
        .select()
        .from(permissions)
        .where(
          and(
            inArray(permissions.name, permissionNames),
            or(
              eq(permissions.tenantId, tenantId),
              isNull(permissions.tenantId)
            )
          )
        );
      
      // Assign permissions to role
      for (const permission of permissionsList) {
        await db.insert(rolePermissions).values({
          roleId: role.id,
          permissionId: permission.id,
        });
      }
      
      return true;
    }
    
    return false;
  }

  /**
   * Apply role template to tenant and all child tenants
   */
  async applyRoleTemplateRecursively(tenantId: number, templateId: number) {
    // Apply to current tenant
    await this.applyRoleTemplate(tenantId, templateId);
    
    // Get all child tenants
    const descendants = await this.getTenantDescendants(tenantId);
    
    // Apply to each child tenant
    let affectedTenants = 0;
    for (const child of descendants) {
      const result = await this.applyRoleTemplate(child.id, templateId);
      if (result) {
        affectedTenants++;
      }
    }
    
    return { affectedTenants };
  }

  /**
   * Get inheritable role templates
   */
  async getInheritableRoleTemplates() {
    return await db
      .select()
      .from(tenantRoleTemplates)
      .where(eq(tenantRoleTemplates.isInheritable, true));
  }

  /**
   * Get inherited role templates for a tenant
   */
  async getInheritedRoleTemplates(tenantId: number) {
    const tenant = await this.getTenantById(tenantId);
    if (!tenant || !tenant.parentId) {
      return [];
    }
    
    // Get inheritable templates from parent
    const parentTemplates = await db
      .select({
        template: tenantRoleTemplates,
        tenant: tenants,
      })
      .from(tenantRoleTemplates)
      .innerJoin(roles, eq(roles.name, tenantRoleTemplates.name))
      .innerJoin(tenants, eq(tenants.id, roles.tenantId))
      .where(
        and(
          eq(tenants.id, tenant.parentId),
          eq(tenantRoleTemplates.isInheritable, true)
        )
      );
    
    // Transform templates to include source tenant info
    return parentTemplates.map(({ template, tenant }) => ({
      ...template,
      sourceTenantId: tenant.id,
      sourceTenantName: tenant.name,
    }));
  }

  /**
   * Apply default role templates to tenant
   */
  async applyDefaultRoleTemplates(tenantId: number) {
    // Get default role templates
    const defaultTemplates = await db
      .select()
      .from(tenantRoleTemplates)
      .where(eq(tenantRoleTemplates.isDefault, true));
    
    // Apply each template
    for (const template of defaultTemplates) {
      // Create role
      const role = await db.insert(roles).values({
        name: template.name,
        description: template.description,
        tenantId: tenantId,
      }).returning().then(rows => rows[0]);
      
      if (role) {
        // Parse permissions
        let permissionNames: string[] = [];
        try {
          permissionNames = JSON.parse(template.permissions as string);
        } catch (error) {
          logger.error('Error parsing role template permissions', { error, templateId: template.id });
          continue;
        }
        
        // Get permission IDs
        const permissionsList = await db
          .select()
          .from(permissions)
          .where(
            and(
              inArray(permissions.name, permissionNames),
              or(
                eq(permissions.tenantId, tenantId),
                isNull(permissions.tenantId)
              )
            )
          );
        
        // Assign permissions to role
        for (const permission of permissionsList) {
          await db.insert(rolePermissions).values({
            roleId: role.id,
            permissionId: permission.id,
          });
        }
      }
    }
  }
} 