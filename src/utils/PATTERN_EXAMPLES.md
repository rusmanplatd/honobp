# Pattern Examples

This document provides comprehensive examples of the correct patterns to follow when implementing components in the codebase.

## Controller Examples

### Basic CRUD Controller

```typescript
// src/controllers/resource.controller.ts
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { logger } from "../utils/observability";
import { validateRequestAndThrow } from "../utils/validator";
import * as resourceService from "../services/resource.service";
import {
  createResourceSchema,
  updateResourceSchema,
  resourceIdSchema,
} from "../schemas/resource.schema";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  createdResponse,
  handleControllerError,
  badRequestResponse,
} from "../utils/responseUtils";

/**
 * Get all resources with pagination and filtering
 */
export async function getAllResources(c: Context) {
  try {
    const tenantId = c.get("tenant")?.id;
    if (!tenantId) {
      return badRequestResponse(c, "Tenant ID is required");
    }

    // Extract query parameters
    const page = parseInt(c.req.query("page") || "1", 10);
    const limit = parseInt(c.req.query("limit") || "20", 10);
    const status = c.req.query("status");

    const result = await resourceService.getAllResources(tenantId, {
      page,
      limit,
      status,
    });

    return successResponse(c, result);
  } catch (error) {
    return handleControllerError(c, error, "resources");
  }
}

/**
 * Get resource by ID
 */
export async function getResourceById(c: Context) {
  try {
    const id = c.req.param("id");
    const tenantId = c.get("tenant")?.id;

    if (!tenantId) {
      return badRequestResponse(c, "Tenant ID is required");
    }

    // Validate ID parameter
    if (!resourceIdSchema.safeParse({ id }).success) {
      return badRequestResponse(c, "Invalid resource ID");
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

/**
 * Create a new resource
 */
export async function createResource(c: Context) {
  try {
    const tenantId = c.get("tenant")?.id;

    if (!tenantId) {
      return badRequestResponse(c, "Tenant ID is required");
    }

    // Validate request body
    const data = await validateRequestAndThrow(c, createResourceSchema);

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

/**
 * Update a resource
 */
export async function updateResource(c: Context) {
  try {
    const id = c.req.param("id");
    const tenantId = c.get("tenant")?.id;

    if (!tenantId) {
      return badRequestResponse(c, "Tenant ID is required");
    }

    // Validate request body
    const data = await validateRequestAndThrow(c, updateResourceSchema);

    // Check if resource exists and belongs to tenant
    const existingResource = await resourceService.getResourceById(id);

    if (!existingResource) {
      return notFoundResponse(c, "Resource not found");
    }

    if (existingResource.tenantId !== tenantId) {
      return notFoundResponse(c, "Resource not found");
    }

    const updatedResource = await resourceService.updateResource(id, data);

    if (!updatedResource) {
      return errorResponse(c, "Failed to update resource", 500);
    }

    return successResponse(c, updatedResource);
  } catch (error) {
    return handleControllerError(c, error, "resource update");
  }
}

/**
 * Delete a resource
 */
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

    const success = await resourceService.deleteResource(id);

    if (!success) {
      return errorResponse(c, "Failed to delete resource", 500);
    }

    return successResponse(c, { message: "Resource deleted successfully" });
  } catch (error) {
    return handleControllerError(c, error, "resource deletion");
  }
}
```

## Service Examples

### Class-based Service (Complex Services with State)

```typescript
// src/services/resource.service.ts
import { db } from "../db";
import { resources } from "../db/schema";
import { eq, and, desc, asc, sql } from "drizzle-orm";
import { logger } from "../utils/observability";
import type { Resource, NewResource } from "../db/schema";

export class ResourceService {
  /**
   * Get all resources for a tenant with pagination and filtering
   */
  async getAllResources(
    tenantId: string,
    options: {
      page?: number;
      limit?: number;
      status?: string;
      orderBy?: "name" | "createdAt";
      orderDirection?: "asc" | "desc";
    } = {}
  ): Promise<{
    data: Resource[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }> {
    try {
      const page = options.page || 1;
      const limit = options.limit || 20;
      const offset = (page - 1) * limit;

      let whereConditions = [eq(resources.tenantId, tenantId)];

      if (options.status) {
        whereConditions.push(eq(resources.status, options.status));
      }

      // Get total count
      const totalResult = await db
        .select({ count: sql<number>`count(*)` })
        .from(resources)
        .where(and(...whereConditions));

      const total = totalResult[0]?.count || 0;
      const totalPages = Math.ceil(total / limit);

      // Apply ordering
      const orderBy = options.orderBy || "createdAt";
      const orderDirection = options.orderDirection || "desc";
      const orderColumn = resources[orderBy];
      const orderFunc = orderDirection === "desc" ? desc : asc;

      // Get paginated results
      const data = await db
        .select()
        .from(resources)
        .where(and(...whereConditions))
        .orderBy(orderFunc(orderColumn))
        .limit(limit)
        .offset(offset);

      return {
        data,
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
      };
    } catch (error) {
      logger.error("Error getting resources", {
        error: error instanceof Error ? error.message : "Unknown error",
        tenantId,
        options,
      });
      throw error;
    }
  }

  /**
   * Get resource by ID
   */
  async getResourceById(id: string): Promise<Resource | null> {
    try {
      const result = await db
        .select()
        .from(resources)
        .where(eq(resources.id, id))
        .limit(1);

      return result[0] || null;
    } catch (error) {
      logger.error("Error getting resource by ID", {
        error: error instanceof Error ? error.message : "Unknown error",
        id,
      });
      return null;
    }
  }

  /**
   * Create a new resource
   */
  async createResource(data: NewResource): Promise<Resource | null> {
    try {
      const [newResource] = await db
        .insert(resources)
        .values(data)
        .returning();

      return newResource;
    } catch (error) {
      logger.error("Error creating resource", {
        error: error instanceof Error ? error.message : "Unknown error",
        data,
      });
      return null;
    }
  }

  /**
   * Update a resource
   */
  async updateResource(
    id: string,
    data: Partial<NewResource>
  ): Promise<Resource | null> {
    try {
      const result = await db
        .update(resources)
        .set({
          ...data,
          updatedAt: new Date(),
        })
        .where(eq(resources.id, id))
        .returning();

      return result.length > 0 ? result[0] : null;
    } catch (error) {
      logger.error("Error updating resource", {
        error: error instanceof Error ? error.message : "Unknown error",
        id,
        data,
      });
      return null;
    }
  }

  /**
   * Delete a resource
   */
  async deleteResource(id: string): Promise<boolean> {
    try {
      const result = await db
        .delete(resources)
        .where(eq(resources.id, id))
        .returning();

      return result.length > 0;
    } catch (error) {
      logger.error("Error deleting resource", {
        error: error instanceof Error ? error.message : "Unknown error",
        id,
      });
      return false;
    }
  }
}
```

### Function-based Service (Simple Utility Services)

```typescript
// src/services/utility.service.ts
import { logger } from "../utils/observability";
import { getCache } from "../utils/cache";

const cache = getCache("utility");

/**
 * Generate a unique slug from a string
 */
export function generateSlug(input: string): string {
  try {
    return input
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  } catch (error) {
    logger.error("Error generating slug", {
      error: error instanceof Error ? error.message : "Unknown error",
      input,
    });
    return "";
  }
}

/**
 * Cache a value with TTL
 */
export async function cacheValue(
  key: string,
  value: any,
  ttl: number = 3600
): Promise<boolean> {
  try {
    await cache.set(key, JSON.stringify(value), ttl);
    return true;
  } catch (error) {
    logger.error("Error caching value", {
      error: error instanceof Error ? error.message : "Unknown error",
      key,
      ttl,
    });
    return false;
  }
}

/**
 * Get cached value
 */
export async function getCachedValue<T>(key: string): Promise<T | null> {
  try {
    const cached = await cache.get(key);
    return cached ? JSON.parse(cached) : null;
  } catch (error) {
    logger.error("Error getting cached value", {
      error: error instanceof Error ? error.message : "Unknown error",
      key,
    });
    return null;
  }
}
```

## Schema Examples

```typescript
// src/schemas/resource.schema.ts
import { z } from "zod";

// Base validation schemas
export const resourceSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  status: z.enum(["active", "inactive", "archived"]).default("active"),
  metadata: z.record(z.any()).optional(),
  tags: z.array(z.string()).optional(),
});

export const createResourceSchema = resourceSchema;

export const updateResourceSchema = resourceSchema.partial();

export const resourceIdSchema = z.object({
  id: z.string().length(26), // ULID length
});

// Response schemas for OpenAPI
export const resourceResponseSchema = z.object({
  success: z.boolean(),
  data: resourceSchema.extend({
    id: z.string(),
    tenantId: z.string(),
    createdAt: z.date(),
    updatedAt: z.date(),
  }),
});

export const resourcesResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    data: z.array(resourceResponseSchema.shape.data),
    pagination: z.object({
      page: z.number(),
      limit: z.number(),
      total: z.number(),
      totalPages: z.number(),
    }),
  }),
});

export const errorResponseSchema = z.object({
  success: z.boolean().default(false),
  message: z.string(),
  errors: z.array(z.string()).optional(),
});

// Export types
export type CreateResourceInput = z.infer<typeof createResourceSchema>;
export type UpdateResourceInput = z.infer<typeof updateResourceSchema>;
export type ResourceResponse = z.infer<typeof resourceResponseSchema>;
```

## Route Examples

```typescript
// src/routes/resource.routes.ts
import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { z } from "zod";
import * as resourceController from "../controllers/resource.controller";
import { authMiddleware } from "../middlewares/auth";
import { tenantMiddleware } from "../middlewares/tenant";
import { permissionMiddleware } from "../middlewares/permission";
import {
  resourceResponseSchema,
  resourcesResponseSchema,
  createResourceSchema,
  updateResourceSchema,
  resourceIdSchema,
  errorResponseSchema,
} from "../schemas/resource.schema";

const router = new OpenAPIHono();

// Apply middleware in order: auth, tenant, permission
router.use("/*", authMiddleware());
router.use("/*", tenantMiddleware());

// Get all resources
router.openapi(
  createRoute({
    method: "get",
    path: "/",
    tags: ["Resources"],
    summary: "Get all resources",
    description: "Retrieve all resources with pagination and filtering",
    security: [{ bearerAuth: [] }],
    request: {
      query: z.object({
        page: z.string().optional(),
        limit: z.string().optional(),
        status: z.enum(["active", "inactive", "archived"]).optional(),
      }),
    },
    responses: {
      200: {
        description: "Resources retrieved successfully",
        content: {
          "application/json": {
            schema: resourcesResponseSchema,
          },
        },
      },
      400: {
        description: "Bad request",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  resourceController.getAllResources
);

// Get resource by ID
router.openapi(
  createRoute({
    method: "get",
    path: "/{id}",
    tags: ["Resources"],
    summary: "Get resource by ID",
    description: "Retrieve a specific resource by its ID",
    security: [{ bearerAuth: [] }],
    request: {
      params: resourceIdSchema,
    },
    responses: {
      200: {
        description: "Resource retrieved successfully",
        content: {
          "application/json": {
            schema: resourceResponseSchema,
          },
        },
      },
      404: {
        description: "Resource not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  resourceController.getResourceById
);

// Create resource - requires create permission
router.use("/", permissionMiddleware("resources:create"));
router.openapi(
  createRoute({
    method: "post",
    path: "/",
    tags: ["Resources"],
    summary: "Create a new resource",
    description: "Create a new resource in the system",
    security: [{ bearerAuth: [] }],
    request: {
      body: {
        content: {
          "application/json": {
            schema: createResourceSchema,
          },
        },
      },
    },
    responses: {
      201: {
        description: "Resource created successfully",
        content: {
          "application/json": {
            schema: resourceResponseSchema,
          },
        },
      },
      400: {
        description: "Validation error",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  resourceController.createResource
);

// Update resource - requires update permission
router.use("/{id}", permissionMiddleware("resources:update"));
router.openapi(
  createRoute({
    method: "put",
    path: "/{id}",
    tags: ["Resources"],
    summary: "Update a resource",
    description: "Update an existing resource",
    security: [{ bearerAuth: [] }],
    request: {
      params: resourceIdSchema,
      body: {
        content: {
          "application/json": {
            schema: updateResourceSchema,
          },
        },
      },
    },
    responses: {
      200: {
        description: "Resource updated successfully",
        content: {
          "application/json": {
            schema: resourceResponseSchema,
          },
        },
      },
      404: {
        description: "Resource not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  resourceController.updateResource
);

// Delete resource - requires delete permission
router.use("/{id}", permissionMiddleware("resources:delete"));
router.openapi(
  createRoute({
    method: "delete",
    path: "/{id}",
    tags: ["Resources"],
    summary: "Delete a resource",
    description: "Delete an existing resource",
    security: [{ bearerAuth: [] }],
    request: {
      params: resourceIdSchema,
    },
    responses: {
      200: {
        description: "Resource deleted successfully",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              data: z.object({
                message: z.string(),
              }),
            }),
          },
        },
      },
      404: {
        description: "Resource not found",
        content: {
          "application/json": {
            schema: errorResponseSchema,
          },
        },
      },
    },
  }),
  resourceController.deleteResource
);

export default router;
```

## Key Pattern Points

### Controller Patterns
1. **Always use function exports** - Never use classes for controllers
2. **Use `validateRequestAndThrow()` for validation** - Clean and simple
3. **Use helper functions for responses** - badRequestResponse, notFoundResponse, etc.
4. **Use `handleControllerError` in catch blocks** - Consistent error handling
5. **Use wrapper format for responses** - `{ success: true, data: ... }`

### Service Patterns
1. **Use classes for complex services** - When state is needed
2. **Use functions for utilities** - For simple, stateless operations
3. **Return null for not-found** - Don't throw for missing resources
4. **Throw for exceptional cases** - Database errors, validation failures
5. **Always log errors** - Include context and stack traces

### Schema Patterns
1. **Group related schemas** - Keep them in the same file
2. **Export response schemas** - For OpenAPI documentation
3. **Use consistent naming** - Follow established conventions
4. **Define types from schemas** - Export TypeScript types

### Route Patterns
1. **Use OpenAPIHono** - With createRoute pattern
2. **Apply middleware in order** - auth, tenant, permission
3. **Import schemas** - Don't define inline
4. **Define comprehensive responses** - Include error cases

### Available Helper Functions

**Response Helpers:**
- `successResponse(c, data, status = 200)` - Success responses
- `createdResponse(c, data)` - 201 Created responses
- `errorResponse(c, message, status = 500)` - Custom error responses

**Error Helpers:**
- `badRequestResponse(c, message)` - 400 Bad Request
- `unauthorizedResponse(c, message)` - 401 Unauthorized
- `forbiddenResponse(c, message)` - 403 Forbidden
- `notFoundResponse(c, message)` - 404 Not Found
- `handleControllerError(c, error, resourceName)` - Standardized error handling

These patterns ensure consistency, maintainability, and clean code across the entire codebase. 