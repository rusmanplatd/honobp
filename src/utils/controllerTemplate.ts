import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { logger } from "./observability";
import { validateRequestAndThrow } from "./validator";
import { z } from "zod";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  createdResponse,
  handleControllerError,
  badRequestResponse,
} from "./responseUtils";

/**
 * Controller Template
 *
 * This file provides a template and examples for creating controllers with consistent patterns.
 * Use this as a reference when creating new controllers or updating existing ones.
 */

// Example schemas (in real code, these would be imported from schema files)
const createResourceSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  status: z.enum(["active", "inactive", "archived"]),
  metadata: z.record(z.string(), z.any()).optional(),
});

const updateResourceSchema = createResourceSchema.partial();

// Example service (in real code, this would be imported from a service file)
const resourceService = {
  getAllResources: async (tenantId: string, options: any) => ({
    data: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
  }),
  getResourceById: async (id: string) => ({
    id,
    name: "Example Resource",
    tenantId: "tenant-123",
  }),
  createResource: async (data: any) => ({ id: "resource-123", ...data }),
  updateResource: async (id: string, data: any) => ({ id, ...data }),
  deleteResource: async (id: string) => true,
};

/**
 * Example controller for a resource
 */

// Get all resources
export async function getAllResources(c: Context) {
  try {
    const tenantId = c.get("tenant")?.id;
    if (!tenantId) {
      return badRequestResponse(c, "Tenant ID is required");
    }

    // Extract query parameters
    const page = parseInt(c.req.query("page") || "1", 10);
    const limit = parseInt(c.req.query("limit") || "20", 10);
    const sortBy = c.req.query("sortBy") || "createdAt";
    const sortOrder = c.req.query("sortOrder") === "asc" ? "asc" : "desc";
    const status = c.req.query("status");
    const search = c.req.query("search");

    // Get resources with options from service
    const result = await resourceService.getAllResources(tenantId, {
      page,
      limit,
      sortBy,
      sortOrder: sortOrder as "asc" | "desc",
      status,
      search,
    });

    return successResponse(c, result);
  } catch (error) {
    return handleControllerError(c, error, "resources");
  }
}

// Get resource by ID
export async function getResourceById(c: Context) {
  try {
    const id = c.req.param("id");
    const tenantId = c.get("tenant")?.id;

    if (!tenantId) {
      return badRequestResponse(c, "Tenant ID is required");
    }

    const resource = await resourceService.getResourceById(id);

    if (!resource) {
      return notFoundResponse(c, "Resource not found");
    }

    // Verify tenant ownership
    if (resource.tenantId !== tenantId) {
      return notFoundResponse(c, "Resource not found");
    }

    return successResponse(c, resource);
  } catch (error) {
    return handleControllerError(c, error, "resource");
  }
}

// Create a new resource
export async function createResource(c: Context) {
  try {
    const tenantId = c.get("tenant")?.id;

    if (!tenantId) {
      return badRequestResponse(c, "Tenant ID is required");
    }

    // Validate request body using validateRequestAndThrow
    const data = await validateRequestAndThrow(c, createResourceSchema);

    // Create resource
    const newResource = await resourceService.createResource({
      ...data,
      tenantId,
    });

    if (!newResource) {
      return errorResponse(c, "Failed to create resource", 500);
    }

    return createdResponse(c, newResource);
  } catch (error) {
    return handleControllerError(c, error, "resource creation");
  }
}

// Update a resource
export async function updateResource(c: Context) {
  try {
    const id = c.req.param("id");
    const tenantId = c.get("tenant")?.id;

    if (!tenantId) {
      return badRequestResponse(c, "Tenant ID is required");
    }

    // Validate request body using validateRequestAndThrow
    const data = await validateRequestAndThrow(c, updateResourceSchema);

    // Check if resource exists and belongs to tenant
    const existingResource = await resourceService.getResourceById(id);

    if (!existingResource) {
      return notFoundResponse(c, "Resource not found");
    }

    if (existingResource.tenantId !== tenantId) {
      return notFoundResponse(c, "Resource not found");
    }

    // Update resource
    const updatedResource = await resourceService.updateResource(id, data);

    if (!updatedResource) {
      return errorResponse(c, "Failed to update resource", 500);
    }

    return successResponse(c, updatedResource);
  } catch (error) {
    return handleControllerError(c, error, "resource update");
  }
}

// Delete a resource
export async function deleteResource(c: Context) {
  try {
    const id = c.req.param("id");
    const tenantId = c.get("tenant")?.id;

    if (!tenantId) {
      return badRequestResponse(c, "Tenant ID is required");
    }

    // Check if resource exists and belongs to tenant
    const existingResource = await resourceService.getResourceById(id);

    if (!existingResource) {
      return notFoundResponse(c, "Resource not found");
    }

    if (existingResource.tenantId !== tenantId) {
      return notFoundResponse(c, "Resource not found");
    }

    // Delete resource
    const success = await resourceService.deleteResource(id);

    if (!success) {
      return errorResponse(c, "Failed to delete resource", 500);
    }

    return successResponse(c, { message: "Resource deleted successfully" });
  } catch (error) {
    return handleControllerError(c, error, "resource deletion");
  }
}
