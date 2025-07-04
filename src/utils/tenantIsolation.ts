import type { Context } from "hono";
import { eq, or, isNull, SQL } from "drizzle-orm";
import { getTenantId } from "./tenantUtils";
import { logger } from "./observability/logger";

/**
 * Helper function to add tenant isolation to a database query
 * @param query The base query object
 * @param table The database table
 * @param tenantId The tenant ID to filter by
 * @returns The query with tenant isolation applied
 */
export function withTenantQuery<T extends { tenantId: any }>(
  query: any,
  table: T,
  tenantId: string | null | undefined,
): any {
  try {
    if (tenantId === undefined || tenantId === null) {
      return query;
    }

    // Add tenant filter - allow either matching tenantId or null (system-wide)
    return query.where(
      or(eq(table.tenantId, tenantId), isNull(table.tenantId)),
    );
  } catch (error) {
    logger.error("Error applying tenant isolation to query", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      tenantId,
    });
    return query;
  }
}

/**
 * Helper function to add tenant isolation to a database query from context
 * @param c Hono context
 * @param query The base query object
 * @param table The database table
 * @returns The query with tenant isolation applied
 */
export function withTenantQueryFromContext<T extends { tenantId: any }>(
  c: Context,
  query: any,
  table: T,
): any {
  try {
    const tenantId = getTenantId(c);
    return withTenantQuery(query, table, tenantId);
  } catch (error) {
    logger.error("Error applying tenant isolation to query from context", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
    });
    return query;
  }
}

/**
 * Creates a WHERE condition for tenant isolation
 * @param table The database table
 * @param tenantId The tenant ID
 * @returns SQL condition for tenant isolation
 */
export function getTenantCondition<T extends { tenantId: any }>(
  table: T,
  tenantId: string | null | undefined,
): SQL<unknown> | undefined {
  if (tenantId === undefined || tenantId === null) {
    return undefined;
  }

  return or(eq(table.tenantId, tenantId), isNull(table.tenantId));
}

/**
 * Creates a WHERE condition for strict tenant isolation (no system-wide records)
 * @param table The database table
 * @param tenantId The tenant ID
 * @returns SQL condition for strict tenant isolation
 */
export function getStrictTenantCondition<T extends { tenantId: any }>(
  table: T,
  tenantId: string | null | undefined,
): SQL<unknown> | undefined {
  if (tenantId === undefined || tenantId === null) {
    return undefined;
  }

  return eq(table.tenantId, tenantId);
}

/**
 * Creates a WHERE condition for tenant isolation from context
 * @param c Hono context
 * @param table The database table
 * @returns SQL condition for tenant isolation
 */
export function getTenantConditionFromContext<T extends { tenantId: any }>(
  c: Context,
  table: T,
): SQL<unknown> | undefined {
  const tenantId = getTenantId(c);
  return getTenantCondition(table, tenantId);
}

/**
 * Creates a WHERE condition for strict tenant isolation from context
 * @param c Hono context
 * @param table The database table
 * @returns SQL condition for strict tenant isolation
 */
export function getStrictTenantConditionFromContext<
  T extends { tenantId: any },
>(c: Context, table: T): SQL<unknown> | undefined {
  const tenantId = getTenantId(c);
  return getStrictTenantCondition(table, tenantId);
}

/**
 * Apply tenant isolation to a database query
 * @param query The database query object
 * @param tenantId The tenant ID
 * @param tenantColumn The column name for tenant ID (default: 'tenant_id')
 * @returns The query with tenant isolation applied
 */
export function applyTenantIsolation(
  query: any,
  tenantId: string,
  tenantColumn = "tenant_id",
) {
  if (!query || !tenantId) return query;

  // Apply tenant isolation based on query type
  if (typeof query.where === "function") {
    return query.where((table: any) => table[tenantColumn] === tenantId);
  }

  return query;
}

/**
 * Apply tenant isolation to a database query using context
 * @param c The Hono context
 * @param query The database query object
 * @param tenantColumn The column name for tenant ID (default: 'tenant_id')
 * @returns The query with tenant isolation applied
 */
export function applyTenantIsolationFromContext(
  c: Context,
  query: any,
  tenantColumn = "tenant_id",
) {
  const tenantId = getTenantId(c);
  if (!tenantId) return query;

  return applyTenantIsolation(query, tenantId, tenantColumn);
}

/**
 * Prepare data for insertion with tenant ID
 * @param data The data to insert
 * @param tenantId The tenant ID
 * @param tenantColumn The column name for tenant ID (default: 'tenant_id')
 * @returns The data with tenant ID added
 */
export function prepareTenantData(
  data: Record<string, any>,
  tenantId: string,
  tenantColumn = "tenant_id",
) {
  if (!data || !tenantId) return data;

  return {
    ...data,
    [tenantColumn]: tenantId,
  };
}

/**
 * Prepare data for insertion with tenant ID from context
 * @param c The Hono context
 * @param data The data to insert
 * @param tenantColumn The column name for tenant ID (default: 'tenant_id')
 * @returns The data with tenant ID added
 */
export function prepareTenantDataFromContext(
  c: Context,
  data: Record<string, any>,
  tenantColumn = "tenant_id",
) {
  const tenantId = getTenantId(c);
  if (!tenantId) return data;

  return prepareTenantData(data, tenantId, tenantColumn);
}

/**
 * Check if a resource belongs to a tenant
 * @param resourceTenantId The tenant ID of the resource
 * @param tenantId The tenant ID to check against
 * @returns True if the resource belongs to the tenant
 */
export function isResourceOwnedByTenant(
  resourceTenantId: string | null | undefined,
  tenantId: string | null | undefined,
): boolean {
  if (!resourceTenantId || !tenantId) return false;
  return resourceTenantId === tenantId;
}

/**
 * Check if a resource belongs to the tenant in the context
 * @param c The Hono context
 * @param resourceTenantId The tenant ID of the resource
 * @returns True if the resource belongs to the tenant in the context
 */
export function isResourceOwnedByContextTenant(
  c: Context,
  resourceTenantId: string | null | undefined,
): boolean {
  const tenantId = getTenantId(c);
  return isResourceOwnedByTenant(resourceTenantId, tenantId);
}
