import type { Context } from "hono";
import { ServiceService } from "../services/service.service";
import { logger } from "../utils/observability/logger";
import { validateRequestAndThrow } from "../utils/validator";
import {
  serviceSchema,
  updateServiceSchema,
  createServiceSchema,
  serviceIdParamSchema,
  serviceResponseSchema,
  servicesResponseSchema,
  categoriesResponseSchema,
  errorResponseSchema,
} from "../schemas/service.schema";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  createdResponse,
  handleControllerError,
} from "../utils/responseUtils";

const serviceService = new ServiceService();

/**
 * Get all services for a tenant
 */
export async function getServices(c: Context) {
  try {
    const tenantId = c.get("tenant")?.id;
    if (!tenantId) {
      return errorResponse(c, "Tenant ID is required", 400);
    }

    const category = c.req.query("category");
    const status = c.req.query("status");
    const orderBy = c.req.query("orderBy") as
      | "name"
      | "order"
      | "createdAt"
      | undefined;
    const orderDirection = c.req.query("orderDirection") as
      | "asc"
      | "desc"
      | undefined;

    const services = await serviceService.getServices(tenantId, {
      category,
      status,
      orderBy,
      orderDirection,
    });

    return successResponse(c, services);
  } catch (error) {
    return handleControllerError(c, error, "services");
  }
}

/**
 * Get service categories
 */
export async function getServiceCategories(c: Context) {
  try {
    const tenantId = c.get("tenant")?.id;
    if (!tenantId) {
      return errorResponse(c, "Tenant ID is required", 400);
    }

    const categories = await serviceService.getServiceCategories(tenantId);

    return successResponse(c, categories);
  } catch (error) {
    return handleControllerError(c, error, "service categories");
  }
}

/**
 * Get service by ID
 */
export async function getServiceById(c: Context) {
  try {
    const id = c.req.param("id");
    const tenantId = c.get("tenant")?.id;

    if (!tenantId) {
      return errorResponse(c, "Tenant ID is required", 400);
    }

    const service = await serviceService.getServiceById(id);

    if (!service) {
      return notFoundResponse(c, "Service not found");
    }

    // Verify tenant ownership
    if (service.tenantId !== tenantId) {
      return notFoundResponse(c, "Service not found");
    }

    return successResponse(c, service);
  } catch (error) {
    return handleControllerError(c, error, "service");
  }
}

/**
 * Create a new service
 */
export async function createService(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, createServiceSchema);
    const tenantId = c.get("tenant")?.id;

    if (!tenantId) {
      return errorResponse(c, "Tenant ID is required", 400);
    }

    const service = await serviceService.createService(tenantId, data);

    return createdResponse(c, service);
  } catch (error) {
    return handleControllerError(c, error, "service creation");
  }
}

/**
 * Update a service
 */
export async function updateService(c: Context) {
  try {
    const id = c.req.param("id");
    const data = await validateRequestAndThrow(c, updateServiceSchema);
    const tenantId = c.get("tenant")?.id;

    if (!tenantId) {
      return errorResponse(c, "Tenant ID is required", 400);
    }

    // Verify service exists and belongs to tenant
    const existingService = await serviceService.getServiceById(id);
    if (!existingService || existingService.tenantId !== tenantId) {
      return notFoundResponse(c, "Service not found");
    }

    const service = await serviceService.updateService(id, data);

    if (!service) {
      return notFoundResponse(c, "Service not found");
    }

    return successResponse(c, service);
  } catch (error) {
    return handleControllerError(c, error, "service update");
  }
}

/**
 * Delete a service
 */
export async function deleteService(c: Context) {
  try {
    const id = c.req.param("id");
    const tenantId = c.get("tenant")?.id;

    if (!tenantId) {
      return errorResponse(c, "Tenant ID is required", 400);
    }

    // Verify service exists and belongs to tenant
    const existingService = await serviceService.getServiceById(id);
    if (!existingService || existingService.tenantId !== tenantId) {
      return notFoundResponse(c, "Service not found");
    }

    const success = await serviceService.deleteService(id);

    if (!success) {
      return notFoundResponse(c, "Service not found");
    }

    return successResponse(c, { message: "Service deleted successfully" });
  } catch (error) {
    return handleControllerError(c, error, "service deletion");
  }
}

/**
 * Seed default services
 */
export async function seedDefaultServices(c: Context) {
  try {
    const tenantId = c.get("tenant")?.id;
    if (!tenantId) {
      return errorResponse(c, "Tenant ID is required", 400);
    }

    await serviceService.seedDefaultServices(tenantId);

    return successResponse(c, {
      message: "Default services seeded successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "default services seeding");
  }
}
