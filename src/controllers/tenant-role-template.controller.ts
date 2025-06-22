import type { Context } from 'hono';
import { TenantService } from '../services/tenant.service';
import { z } from 'zod';
import { OpenAPIHono, createRoute } from '@hono/zod-openapi';

const tenantService = new TenantService();

// Validation schemas
const roleTemplateSchema = z.object({
  name: z.string().min(3).max(100),
  description: z.string().optional(),
  permissions: z.array(z.string()),
  isDefault: z.boolean().optional(),
  isInheritable: z.boolean().optional(),
});

// OpenAPI schemas
const tenantRoleTemplateSchema = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string().nullable(),
  permissions: z.array(z.string()),
  isDefault: z.boolean(),
  isInheritable: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const roleTemplatesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(tenantRoleTemplateSchema),
});

const roleTemplateResponseSchema = z.object({
  success: z.boolean(),
  data: tenantRoleTemplateSchema,
});

const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Routes
export const tenantRoleTemplateRoutes = new OpenAPIHono()
  // Get all role templates
  .openapi(
    createRoute({
      method: 'get',
      path: '/',
      tags: ['Tenant Role Templates'],
      summary: 'Get all role templates',
      description: 'Returns a list of all tenant role templates',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'List of role templates',
          content: {
            'application/json': {
              schema: roleTemplatesResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const templates = await tenantService.getAllRoleTemplates();
      return c.json({ success: true, data: templates });
    }
  )
  
  // Get role template by ID
  .openapi(
    createRoute({
      method: 'get',
      path: '/{id}',
      tags: ['Tenant Role Templates'],
      summary: 'Get role template by ID',
      description: 'Returns a single role template by ID',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Role template details',
          content: {
            'application/json': {
              schema: roleTemplateResponseSchema,
            },
          },
        },
        404: {
          description: 'Role template not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      const template = await tenantService.getRoleTemplateById(id);
      
      if (!template) {
        return c.json({ success: false, message: 'Role template not found' }, 404);
      }
      
      return c.json({ success: true, data: template });
    }
  )
  
  // Create new role template
  .openapi(
    createRoute({
      method: 'post',
      path: '/',
      tags: ['Tenant Role Templates'],
      summary: 'Create new role template',
      description: 'Creates a new role template',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: roleTemplateSchema,
            },
          },
        },
      },
      responses: {
        201: {
          description: 'Role template created',
          content: {
            'application/json': {
              schema: roleTemplateResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const data = await c.req.json();
      const validationResult = roleTemplateSchema.safeParse(data);
      
      if (!validationResult.success) {
        return c.json({ success: false, errors: validationResult.error.errors }, 400);
      }
      
      const template = await tenantService.createRoleTemplate(validationResult.data);
      return c.json({ success: true, data: template }, 201);
    }
  )
  
  // Update role template
  .openapi(
    createRoute({
      method: 'put',
      path: '/{id}',
      tags: ['Tenant Role Templates'],
      summary: 'Update role template',
      description: 'Updates an existing role template',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
        body: {
          content: {
            'application/json': {
              schema: roleTemplateSchema.partial(),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Role template updated',
          content: {
            'application/json': {
              schema: roleTemplateResponseSchema,
            },
          },
        },
        400: {
          description: 'Invalid input',
        },
        404: {
          description: 'Role template not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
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
  )
  
  // Delete role template
  .openapi(
    createRoute({
      method: 'delete',
      path: '/{id}',
      tags: ['Tenant Role Templates'],
      summary: 'Delete role template',
      description: 'Deletes an existing role template',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Role template deleted',
          content: {
            'application/json': {
              schema: successResponseSchema,
            },
          },
        },
        404: {
          description: 'Role template not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param');
      
      const existingTemplate = await tenantService.getRoleTemplateById(id);
      if (!existingTemplate) {
        return c.json({ success: false, message: 'Role template not found' }, 404);
      }
      
      await tenantService.deleteRoleTemplate(id);
      return c.json({ success: true, message: 'Role template deleted successfully' });
    }
  )
  
  // Apply role template to tenant
  .openapi(
    createRoute({
      method: 'post',
      path: '/{id}/apply/{tenantId}',
      tags: ['Tenant Role Templates'],
      summary: 'Apply role template to tenant',
      description: 'Applies a role template to a specific tenant',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
          tenantId: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Role template applied',
          content: {
            'application/json': {
              schema: successResponseSchema,
            },
          },
        },
        404: {
          description: 'Role template or tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id, tenantId } = c.req.valid('param');
      
      const existingTemplate = await tenantService.getRoleTemplateById(id);
      if (!existingTemplate) {
        return c.json({ success: false, message: 'Role template not found' }, 404);
      }
      
      const existingTenant = await tenantService.getTenantById(tenantId);
      if (!existingTenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      const result = await tenantService.applyRoleTemplate(tenantId, id);
      
      if (!result) {
        return c.json({ success: false, message: 'Failed to apply role template' }, 500);
      }
      
      return c.json({ success: true, message: 'Role template applied successfully' });
    }
  )
  
  // Apply role template to tenant and all child tenants
  .openapi(
    createRoute({
      method: 'post',
      path: '/{id}/apply-recursive/{tenantId}',
      tags: ['Tenant Role Templates'],
      summary: 'Apply role template recursively',
      description: 'Applies a role template to a tenant and all its child tenants',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          id: z.string().transform((val) => parseInt(val)),
          tenantId: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'Role template applied recursively',
          content: {
            'application/json': {
              schema: successResponseSchema,
            },
          },
        },
        404: {
          description: 'Role template or tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { id, tenantId } = c.req.valid('param');
      
      const existingTemplate = await tenantService.getRoleTemplateById(id);
      if (!existingTemplate) {
        return c.json({ success: false, message: 'Role template not found' }, 404);
      }
      
      const existingTenant = await tenantService.getTenantById(tenantId);
      if (!existingTenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      const result = await tenantService.applyRoleTemplateRecursively(tenantId, id);
      
      return c.json({ 
        success: true, 
        message: `Role template applied successfully to tenant and ${result.affectedTenants} child tenants` 
      });
    }
  )
  
  // Get inheritable role templates
  .openapi(
    createRoute({
      method: 'get',
      path: '/inheritable',
      tags: ['Tenant Role Templates'],
      summary: 'Get inheritable role templates',
      description: 'Returns a list of role templates that can be inherited by child tenants',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'List of inheritable role templates',
          content: {
            'application/json': {
              schema: roleTemplatesResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const templates = await tenantService.getInheritableRoleTemplates();
      return c.json({ success: true, data: templates });
    }
  )
  
  // Get inherited role templates for a tenant
  .openapi(
    createRoute({
      method: 'get',
      path: '/tenant/{tenantId}/inherited',
      tags: ['Tenant Role Templates'],
      summary: 'Get inherited role templates',
      description: 'Returns a list of role templates inherited from parent tenants',
      security: [{ bearerAuth: [] }],
      request: {
        params: z.object({
          tenantId: z.string().transform((val) => parseInt(val)),
        }),
      },
      responses: {
        200: {
          description: 'List of inherited role templates',
          content: {
            'application/json': {
              schema: roleTemplatesResponseSchema,
            },
          },
        },
        404: {
          description: 'Tenant not found',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      const { tenantId } = c.req.valid('param');
      
      const existingTenant = await tenantService.getTenantById(tenantId);
      if (!existingTenant) {
        return c.json({ success: false, message: 'Tenant not found' }, 404);
      }
      
      const templates = await tenantService.getInheritedRoleTemplates(tenantId);
      return c.json({ success: true, data: templates });
    }
  ); 