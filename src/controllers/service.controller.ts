import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { ServiceService } from '../services/service.service';
import { logger } from '../utils/observability/logger';
import {
  serviceSchema,
  updateServiceSchema,
  createServiceSchema,
  serviceIdParamSchema,
  serviceResponseSchema,
  servicesResponseSchema,
  categoriesResponseSchema,
  errorResponseSchema,
} from '../schemas/service.schema';

const serviceService = new ServiceService();

/**
 * Get all services for a tenant
 */
export async function getServices(c: Context) {
  try {
    const tenantId = c.get('tenant')?.id;
    if (!tenantId) {
      throw new HTTPException(400, { message: 'Tenant ID is required' });
    }

    const category = c.req.query('category');
    const status = c.req.query('status');
    const orderBy = c.req.query('orderBy') as 'name' | 'order' | 'createdAt' | undefined;
    const orderDirection = c.req.query('orderDirection') as 'asc' | 'desc' | undefined;

    const services = await serviceService.getServices(tenantId, {
      category,
      status,
      orderBy,
      orderDirection,
    });

    return c.json({
      success: true,
      data: services,
    });
  } catch (error) {
    logger.error('Error getting services', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to get services' });
  }
}

/**
 * Get service by ID
 */
export async function getServiceById(c: Context) {
  try {
    const id = c.req.param('id');
    
    const service = await serviceService.getServiceById(id);
    
    if (!service) {
      throw new HTTPException(404, { message: 'Service not found' });
    }

    return c.json({
      success: true,
      data: service,
    });
  } catch (error) {
    logger.error('Error getting service by ID', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to get service' });
  }
}

/**
 * Create a new service
 */
export async function createService(c: Context) {
  try {
    const tenantId = c.get('tenant')?.id;
    if (!tenantId) {
      throw new HTTPException(400, { message: 'Tenant ID is required' });
    }

    const data = await c.req.json();
    
    // Validate request data
    const validationResult = serviceSchema.safeParse(data);
    if (!validationResult.success) {
      return c.json({
        success: false,
        message: 'Invalid input',
        errors: validationResult.error.errors,
      }, 400);
    }

    const service = await serviceService.createService(tenantId, validationResult.data);
    
    if (!service) {
      throw new HTTPException(500, { message: 'Failed to create service' });
    }

    return c.json({
      success: true,
      data: service,
    }, 201);
  } catch (error) {
    logger.error('Error creating service', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to create service' });
  }
}

/**
 * Update a service
 */
export async function updateService(c: Context) {
  try {
    const id = c.req.param('id');
    const data = await c.req.json();
    
    // Validate request data
    const validationResult = updateServiceSchema.safeParse(data);
    if (!validationResult.success) {
      return c.json({
        success: false,
        message: 'Invalid input',
        errors: validationResult.error.errors,
      }, 400);
    }

    const service = await serviceService.updateService(id, validationResult.data);
    
    if (!service) {
      throw new HTTPException(404, { message: 'Service not found' });
    }

    return c.json({
      success: true,
      data: service,
    });
  } catch (error) {
    logger.error('Error updating service', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to update service' });
  }
}

/**
 * Delete a service
 */
export async function deleteService(c: Context) {
  try {
    const id = c.req.param('id');
    
    const success = await serviceService.deleteService(id);
    
    if (!success) {
      throw new HTTPException(404, { message: 'Service not found' });
    }

    return c.json({
      success: true,
      message: 'Service deleted successfully',
    });
  } catch (error) {
    logger.error('Error deleting service', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to delete service' });
  }
}

/**
 * Get service categories
 */
export async function getServiceCategories(c: Context) {
  try {
    const tenantId = c.get('tenant')?.id;
    if (!tenantId) {
      throw new HTTPException(400, { message: 'Tenant ID is required' });
    }

    const categories = await serviceService.getServiceCategories(tenantId);

    return c.json({
      success: true,
      data: categories,
    });
  } catch (error) {
    logger.error('Error getting service categories', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to get service categories' });
  }
}

/**
 * Seed default services
 */
export async function seedDefaultServices(c: Context) {
  try {
    const tenantId = c.get('tenant')?.id;
    if (!tenantId) {
      throw new HTTPException(400, { message: 'Tenant ID is required' });
    }

    await serviceService.seedDefaultServices(tenantId);

    return c.json({
      success: true,
      message: 'Default services seeded successfully',
    });
  } catch (error) {
    logger.error('Error seeding default services', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(500, { message: 'Failed to seed default services' });
  }
} 