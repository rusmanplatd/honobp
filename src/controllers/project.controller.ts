import type { Context } from 'hono';
import { z } from 'zod';
import { HTTPException } from 'hono/http-exception';
import { ProjectService } from '../services/project.service';
import { logger } from '../utils/observability/logger';

const projectService = new ProjectService();

// Validation schemas
export const projectSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  imageUrl: z.string().url().optional(),
  imageAlt: z.string().optional(),
  status: z.enum(['active', 'inactive', 'completed', 'on-hold']).optional(),
  priority: z.number().int().min(0).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  tags: z.array(z.string()).optional(),
  metadata: z.record(z.any()).optional(),
  serviceIds: z.array(z.string()).optional(),
});

export const updateProjectSchema = projectSchema.partial();

// Additional schemas from routes
export const createProjectSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  imageUrl: z.string().url().optional(),
  imageAlt: z.string().optional(),
  status: z.enum(['active', 'inactive', 'completed', 'on-hold']).optional(),
  priority: z.number().int().min(0).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  tags: z.array(z.string()).optional(),
  metadata: z.record(z.any()).optional(),
  serviceIds: z.array(z.string()).optional(),
});

export const projectIdParamSchema = z.object({
  id: z.string().length(26),
});

export const projectResponseSchema = z.object({
  success: z.boolean(),
  data: projectSchema,
});

export const projectsResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(projectSchema),
});

export const featureStatusResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    enabled: z.boolean(),
  }),
});

export const serviceSchema = z.object({
  id: z.string().length(26),
  tenantId: z.string().length(26).nullable(),
  name: z.string().max(100),
  description: z.string().nullable(),
  category: z.string().max(50),
  icon: z.string().max(100).nullable(),
  color: z.string().max(20).nullable(),
  status: z.string().max(50).default('active'),
  metadata: z.record(z.any()).nullable(),
  order: z.number().int().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  createdBy: z.string().length(26).nullable(),
  updatedBy: z.string().length(26).nullable(),
});

export const servicesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(serviceSchema),
});

export const errorResponseSchema = z.object({
  success: z.boolean().default(false),
  message: z.string(),
  errors: z.array(z.any()).optional(),
});

/**
 * Get all projects for a tenant
 */
export async function getProjects(c: Context) {
  try {
    const tenantId = c.get('tenant')?.id;
    if (!tenantId) {
      throw new HTTPException(400, { message: 'Tenant ID is required' });
    }

    const status = c.req.query('status');
    const includeImages = c.req.query('includeImages') === 'true';
    const withServices = c.req.query('withServices') === 'true';
    const orderBy = c.req.query('orderBy') as 'name' | 'priority' | 'createdAt' | undefined;
    const orderDirection = c.req.query('orderDirection') as 'asc' | 'desc' | undefined;

    let projects;
    if (withServices) {
      projects = await projectService.getProjectsWithServices(tenantId, {
        status,
        includeImages,
      });
    } else {
      projects = await projectService.getProjects(tenantId, {
        status,
        includeImages,
        orderBy,
        orderDirection,
      });
    }

    return c.json({
      success: true,
      data: projects,
    });
  } catch (error) {
    logger.error('Error getting projects', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to get projects' });
  }
}

/**
 * Get project by ID
 */
export async function getProjectById(c: Context) {
  try {
    const id = c.req.param('id');
    const includeImages = c.req.query('includeImages') !== 'false';
    
    const project = await projectService.getProjectById(id, includeImages);
    
    if (!project) {
      throw new HTTPException(404, { message: 'Project not found' });
    }

    return c.json({
      success: true,
      data: project,
    });
  } catch (error) {
    logger.error('Error getting project by ID', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to get project' });
  }
}

/**
 * Create a new project
 */
export async function createProject(c: Context) {
  try {
    const tenantId = c.get('tenant')?.id;
    if (!tenantId) {
      throw new HTTPException(400, { message: 'Tenant ID is required' });
    }

    const data = await c.req.json();
    
    // Validate request data
    const validationResult = projectSchema.safeParse(data);
    if (!validationResult.success) {
      return c.json({
        success: false,
        message: 'Invalid input',
        errors: validationResult.error.errors,
      }, 400);
    }

    const projectData = {
      ...validationResult.data,
      startDate: validationResult.data.startDate ? new Date(validationResult.data.startDate) : undefined,
      endDate: validationResult.data.endDate ? new Date(validationResult.data.endDate) : undefined,
    };

    const project = await projectService.createProject(tenantId, projectData);
    
    if (!project) {
      throw new HTTPException(500, { message: 'Failed to create project' });
    }

    return c.json({
      success: true,
      data: project,
    }, 201);
  } catch (error) {
    logger.error('Error creating project', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to create project' });
  }
}

/**
 * Update a project
 */
export async function updateProject(c: Context) {
  try {
    const id = c.req.param('id');
    const data = await c.req.json();
    
    // Validate request data
    const validationResult = updateProjectSchema.safeParse(data);
    if (!validationResult.success) {
      return c.json({
        success: false,
        message: 'Invalid input',
        errors: validationResult.error.errors,
      }, 400);
    }

    const projectData = {
      ...validationResult.data,
      startDate: validationResult.data.startDate ? new Date(validationResult.data.startDate) : undefined,
      endDate: validationResult.data.endDate ? new Date(validationResult.data.endDate) : undefined,
    };

    const project = await projectService.updateProject(id, projectData);
    
    if (!project) {
      throw new HTTPException(404, { message: 'Project not found' });
    }

    return c.json({
      success: true,
      data: project,
    });
  } catch (error) {
    logger.error('Error updating project', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to update project' });
  }
}

/**
 * Delete a project
 */
export async function deleteProject(c: Context) {
  try {
    const id = c.req.param('id');
    
    const success = await projectService.deleteProject(id);
    
    if (!success) {
      throw new HTTPException(404, { message: 'Project not found' });
    }

    return c.json({
      success: true,
      message: 'Project deleted successfully',
    });
  } catch (error) {
    logger.error('Error deleting project', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to delete project' });
  }
}

/**
 * Get services for a project
 */
export async function getProjectServices(c: Context) {
  try {
    const projectId = c.req.param('id');
    
    const services = await projectService.getProjectServices(projectId);

    return c.json({
      success: true,
      data: services,
    });
  } catch (error) {
    logger.error('Error getting project services', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to get project services' });
  }
}

/**
 * Toggle project images feature flag
 */
export async function toggleProjectImagesFeature(c: Context) {
  try {
    const tenantId = c.get('tenant')?.id;
    if (!tenantId) {
      throw new HTTPException(400, { message: 'Tenant ID is required' });
    }

    const { enabled } = await c.req.json();
    
    if (typeof enabled !== 'boolean') {
      throw new HTTPException(400, { message: 'enabled field must be a boolean' });
    }

    const success = await projectService.toggleProjectImagesFeature(tenantId, enabled);
    
    if (!success) {
      throw new HTTPException(500, { message: 'Failed to update feature flag' });
    }

    return c.json({
      success: true,
      message: `Project images feature ${enabled ? 'enabled' : 'disabled'} successfully`,
      data: { enabled },
    });
  } catch (error) {
    logger.error('Error toggling project images feature', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to toggle project images feature' });
  }
}

/**
 * Check project images feature status
 */
export async function getProjectImagesFeatureStatus(c: Context) {
  try {
    const tenantId = c.get('tenant')?.id;
    if (!tenantId) {
      throw new HTTPException(400, { message: 'Tenant ID is required' });
    }

    const enabled = await projectService.isProjectImagesEnabled(tenantId);

    return c.json({
      success: true,
      data: { enabled },
    });
  } catch (error) {
    logger.error('Error getting project images feature status', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to get project images feature status' });
  }
} 