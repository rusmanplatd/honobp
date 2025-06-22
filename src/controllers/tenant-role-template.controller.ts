import type { Context } from 'hono';
import { TenantService } from '../services/tenant.service';
import { z } from 'zod';

const tenantService = new TenantService();

// Validation schemas
export const roleTemplateSchema = z.object({
  name: z.string().min(3).max(100),
  description: z.string().optional(),
  permissions: z.array(z.string()),
  isDefault: z.boolean().optional(),
  isInheritable: z.boolean().optional(),
});

// OpenAPI schemas
export const tenantRoleTemplateSchema = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string().nullable(),
  permissions: z.array(z.string()),
  isDefault: z.boolean(),
  isInheritable: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const roleTemplatesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantRoleTemplateSchema),
});

export const roleTemplateResponseSchema = z.object({
  success: z.boolean(),
  data: tenantRoleTemplateSchema,
});

export const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Controller functions

/**
 * Get all role templates
 */
export async function getAllRoleTemplates(c: Context) {
  const templates = await tenantService.getAllRoleTemplates();
  return c.json({ success: true, data: templates });
}

/**
 * Get role template by ID
 */
export async function getRoleTemplateById(c: Context) {
  const id = parseInt(c.req.param('id'));
  const template = await tenantService.getRoleTemplateById(id);
  
  if (!template) {
    return c.json({ success: false, message: 'Role template not found' }, 404);
  }
  
  return c.json({ success: true, data: template });
}

/**
 * Create new role template
 */
export async function createRoleTemplate(c: Context) {
  const data = await c.req.json();
  const validationResult = roleTemplateSchema.safeParse(data);
  
  if (!validationResult.success) {
    return c.json({ success: false, errors: validationResult.error.errors }, 400);
  }
  
  const template = await tenantService.createRoleTemplate(validationResult.data);
  return c.json({ success: true, data: template }, 201);
}

/**
 * Update role template
 */
export async function updateRoleTemplate(c: Context) {
  const id = parseInt(c.req.param('id'));
  const data = await c.req.json();
  const validationResult = roleTemplateSchema.partial().safeParse(data);
  
  if (!validationResult.success) {
    return c.json({ success: false, errors: validationResult.error.errors }, 400);
  }
  
  const existingTemplate = await tenantService.getRoleTemplateById(id);
  if (!existingTemplate) {
    return c.json({ success: false, message: 'Role template not found' }, 404);
  }
  
  const template = await tenantService.updateRoleTemplate(id, validationResult.data);
  return c.json({ success: true, data: template });
}

/**
 * Delete role template
 */
export async function deleteRoleTemplate(c: Context) {
  const id = parseInt(c.req.param('id'));
  
  const existingTemplate = await tenantService.getRoleTemplateById(id);
  if (!existingTemplate) {
    return c.json({ success: false, message: 'Role template not found' }, 404);
  }
  
  await tenantService.deleteRoleTemplate(id);
  return c.json({ success: true, message: 'Role template deleted successfully' });
}

/**
 * Apply role template to tenant
 */
export async function applyRoleTemplateToTenant(c: Context) {
  const { templateId, tenantId } = c.req.valid('param');
  
  const template = await tenantService.getRoleTemplateById(templateId);
  if (!template) {
    return c.json({ success: false, message: 'Role template not found' }, 404);
  }
  
  const tenant = await tenantService.getTenantById(tenantId);
  if (!tenant) {
    return c.json({ success: false, message: 'Tenant not found' }, 404);
  }
  
  const result = await tenantService.applyRoleTemplateToTenant(templateId, tenantId);
  
  if (!result) {
    return c.json({ success: false, message: 'Failed to apply role template to tenant' }, 500);
  }
  
  return c.json({ success: true, message: 'Role template applied to tenant successfully' });
}

/**
 * Get default role templates
 */
export async function getDefaultRoleTemplates(c: Context) {
  const templates = await tenantService.getDefaultRoleTemplates();
  return c.json({ success: true, data: templates });
}

/**
 * Set role template as default
 */
export async function setRoleTemplateAsDefault(c: Context) {
  const { id } = c.req.valid('param');
  
  const template = await tenantService.getRoleTemplateById(id);
  if (!template) {
    return c.json({ success: false, message: 'Role template not found' }, 404);
  }
  
  const result = await tenantService.setRoleTemplateAsDefault(id);
  
  if (!result) {
    return c.json({ success: false, message: 'Failed to set role template as default' }, 500);
  }
  
  return c.json({ success: true, message: 'Role template set as default successfully' });
}

/**
 * Remove role template from defaults
 */
export async function removeRoleTemplateFromDefaults(c: Context) {
  const { id } = c.req.valid('param');
  
  const template = await tenantService.getRoleTemplateById(id);
  if (!template) {
    return c.json({ success: false, message: 'Role template not found' }, 404);
  }
  
  const result = await tenantService.removeRoleTemplateFromDefaults(id);
  
  if (!result) {
    return c.json({ success: false, message: 'Failed to remove role template from defaults' }, 500);
  }
  
  return c.json({ success: true, message: 'Role template removed from defaults successfully' });
} 