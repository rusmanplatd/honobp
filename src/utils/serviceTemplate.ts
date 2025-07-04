import { db } from "../db";
import { logger } from "./observability";
import { eq, and, desc, asc, sql } from "drizzle-orm";

/**
 * Service Template
 *
 * This file provides a template and examples for creating services with consistent patterns.
 * Use this as a reference when creating new services or updating existing ones.
 */

// This is a placeholder - in real implementation, import your table schema
const resources = {
  id: { name: "id" },
  tenantId: { name: "tenantId" },
  name: { name: "name" },
  createdAt: { name: "createdAt" },
  updatedAt: { name: "updatedAt" },
  // Add other columns as needed
};

/**
 * Service Template
 * Use this template to create consistent services
 */

// Service operation types
export interface ServiceOptions {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  filter?: Record<string, unknown>;
}

export interface PaginationResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/**
 * Base Service Class
 * Use this class as a base for your services
 */
export class BaseService {
  protected tableName: string;

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  /**
   * Get all resources with pagination
   */
  async getAllResources<T = unknown>(
    tenantId: string,
    table: any, // Table reference from schema
    options: ServiceOptions = {},
  ): Promise<PaginationResult<T>> {
    try {
      // Default values
      const page = options.page || 1;
      const limit = options.limit || 20;
      const sortBy = options.sortBy || "createdAt";
      const sortOrder = options.sortOrder || "desc";
      const filter = options.filter || {};

      // Build where conditions
      let whereConditions = [eq(table.tenantId, tenantId)];

      // Add additional filters
      Object.entries(filter).forEach(([key, value]) => {
        if (value !== undefined && table[key]) {
          whereConditions.push(eq(table[key], value));
        }
      });

      // Count total
      const total = await db
        .select({ count: sql`count(*)` })
        .from(table)
        .where(and(...whereConditions))
        .then((result) => Number(result[0].count));

      // Calculate total pages
      const totalPages = Math.ceil(total / limit);

      // Apply sorting
      const orderColumn = (sortBy && table[sortBy]) || table.createdAt;
      const orderFunc = sortOrder === "desc" ? desc : asc;

      // Get data with pagination
      const data = await db
        .select()
        .from(table)
        .where(and(...whereConditions))
        .orderBy(orderFunc(orderColumn))
        .limit(limit)
        .offset((page - 1) * limit);

      return {
        data: data as T[],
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
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
      });

      // Return empty result on error
      return {
        data: [],
        pagination: {
          page: options.page || 1,
          limit: options.limit || 20,
          total: 0,
          totalPages: 0,
        },
      };
    }
  }

  /**
   * Get resource by ID
   */
  async getResourceById<T = unknown>(
    id: string,
    table: any, // Table reference from schema
  ): Promise<T | null> {
    try {
      const result = await db
        .select()
        .from(table)
        .where(eq(table.id, id))
        .limit(1);

      return (result[0] as T) || null;
    } catch (error) {
      logger.error("Error getting resource by ID", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        id,
      });
      return null;
    }
  }

  /**
   * Create a new resource
   */
  async createResource<T = unknown>(
    tenantId: string,
    table: any, // Table reference from schema
    data: Record<string, unknown>,
  ): Promise<T | null> {
    try {
      const [newResource] = await db
        .insert(table)
        .values({
          tenantId,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      return (newResource as T) || null;
    } catch (error) {
      logger.error("Error creating resource", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        tenantId,
      });
      return null;
    }
  }

  /**
   * Update a resource
   */
  async updateResource<T = unknown>(
    id: string,
    table: any, // Table reference from schema
    data: Record<string, unknown>,
  ): Promise<T | null> {
    try {
      const [updatedResource] = await db
        .update(table)
        .set({
          ...data,
          updatedAt: new Date(),
        })
        .where(eq(table.id, id))
        .returning();

      return (updatedResource as T) || null;
    } catch (error) {
      logger.error("Error updating resource", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        id,
      });
      return null;
    }
  }

  /**
   * Delete a resource
   */
  async deleteResource(
    id: string,
    table: any, // Table reference from schema
  ): Promise<boolean> {
    try {
      const result = await db.delete(table).where(eq(table.id, id)).returning();

      return result.length > 0;
    } catch (error) {
      logger.error("Error deleting resource", {
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        id,
      });
      return false;
    }
  }
}

/**
 * Example Function-based Service
 * Use function exports for simple utility services
 */

/**
 * Get all resources
 */
export async function getAllResources<T = unknown>(
  tenantId: string,
  table: any, // Table reference from schema
  options: ServiceOptions = {},
): Promise<T[]> {
  try {
    // Default values
    const page = options.page || 1;
    const limit = options.limit || 20;
    const sortBy = options.sortBy || "createdAt";
    const sortOrder = options.sortOrder || "desc";
    const filter = options.filter || {};

    // Build where conditions
    let whereConditions = [eq(table.tenantId, tenantId)];

    // Add additional filters
    Object.entries(filter).forEach(([key, value]) => {
      if (value !== undefined && table[key]) {
        whereConditions.push(eq(table[key], value));
      }
    });

    // Apply sorting
    const orderColumn = table[sortBy] || table.createdAt;
    const orderFunc = sortOrder === "desc" ? desc : asc;

    // Get data with pagination
    const data = await db
      .select()
      .from(table)
      .where(and(...whereConditions))
      .orderBy(orderFunc(orderColumn))
      .limit(limit)
      .offset((page - 1) * limit);

    return data as T[];
  } catch (error) {
    logger.error("Error in getAllResources", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      tenantId,
    });
    return [];
  }
}

/**
 * Get resource by ID
 */
export async function getResourceById<T = unknown>(
  id: string,
  table: any, // Table reference from schema
): Promise<T | null> {
  try {
    const result = await db
      .select()
      .from(table)
      .where(eq(table.id, id))
      .limit(1);

    return (result[0] as T) || null;
  } catch (error) {
    logger.error("Error in getResourceById", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      id,
    });
    return null;
  }
}

/**
 * Create a new resource
 */
export async function createResource<T = unknown>(
  tenantId: string,
  table: any, // Table reference from schema
  data: Record<string, unknown>,
): Promise<T | null> {
  try {
    const [newResource] = await db
      .insert(table)
      .values({
        tenantId,
        ...data,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return (newResource as T) || null;
  } catch (error) {
    logger.error("Error creating resource", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      tenantId,
    });
    return null;
  }
}

/**
 * Update a resource
 */
export async function updateResource<T = unknown>(
  id: string,
  table: any, // Table reference from schema
  data: Record<string, unknown>,
): Promise<T | null> {
  try {
    const [updatedResource] = await db
      .update(table)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(table.id, id))
      .returning();

    return (updatedResource as T) || null;
  } catch (error) {
    logger.error("Error updating resource", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      id,
    });
    return null;
  }
}

/**
 * Delete a resource
 */
export async function deleteResource(
  id: string,
  table: any, // Table reference from schema
): Promise<boolean> {
  try {
    const result = await db.delete(table).where(eq(table.id, id)).returning();

    return result.length > 0;
  } catch (error) {
    logger.error("Error deleting resource", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      id,
    });
    return false;
  }
}
