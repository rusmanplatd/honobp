import { z } from "zod";

/**
 * Schema Template
 *
 * This file provides a template and examples for creating schemas with consistent patterns.
 * Use this as a reference when creating new schemas or updating existing ones.
 */

/**
 * Base Schema Patterns
 */

// Base entity schema
export const resourceSchema = z.object({
  id: z.string().length(26),
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  status: z.enum(["active", "inactive", "archived"]),
  metadata: z.record(z.string(), z.any()).optional(),
  tenantId: z.string().length(26),
  createdAt: z.date(),
  updatedAt: z.date(),
});

// Response schemas
export const resourceResponseSchema = z.object({
  success: z.boolean(),
  data: resourceSchema,
});

export const resourcesResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(resourceSchema),
  pagination: z
    .object({
      page: z.number().int().positive(),
      limit: z.number().int().positive(),
      total: z.number().int().nonnegative(),
      totalPages: z.number().int().nonnegative(),
    })
    .optional(),
});

export const errorResponseSchema = z.object({
  success: z.boolean().default(false),
  message: z.string(),
  errors: z.array(z.string()).optional(),
});

/**
 * Request Parameter Schemas
 */

// ID parameter schema
export const resourceIdParamSchema = z.object({
  id: z.string().length(26),
});

// Query parameter schemas
export const paginationQuerySchema = z.object({
  page: z.string().regex(/^\d+$/).transform(Number).optional(),
  limit: z.string().regex(/^\d+$/).transform(Number).optional(),
});

export const sortingQuerySchema = z.object({
  sortBy: z.string().optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

export const filterQuerySchema = z.object({
  status: z.enum(["active", "inactive", "archived"]).optional(),
  search: z.string().optional(),
});

/**
 * Request Body Schemas
 */

// Create schema
export const createResourceSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  status: z.enum(["active", "inactive", "archived"]).default("active"),
  metadata: z.record(z.string(), z.any()).optional(),
});

// Update schema
export const updateResourceSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
  status: z.enum(["active", "inactive", "archived"]).optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

// Bulk operation schemas
export const bulkCreateResourcesSchema = z.object({
  resources: z.array(createResourceSchema),
});

export const bulkUpdateResourcesSchema = z.object({
  resources: z.array(
    z.object({
      id: z.string().length(26),
      data: updateResourceSchema,
    }),
  ),
});

export const bulkDeleteResourcesSchema = z.object({
  ids: z.array(z.string().length(26)),
});

/**
 * Success Response Schemas
 */
export const successResponseSchema = z.object({
  success: z.boolean().default(true),
  message: z.string().optional(),
});

export const bulkOperationResponseSchema = z.object({
  success: z.boolean().default(true),
  data: z.object({
    successful: z.array(z.string()),
    failed: z.array(
      z.object({
        id: z.string(),
        reason: z.string(),
      }),
    ),
    summary: z.object({
      total: z.number(),
      successful: z.number(),
      failed: z.number(),
    }),
  }),
});
