import type { Context } from 'hono';
import { getTenantId } from './tenantUtils';
import { eq, and, isNull, or } from 'drizzle-orm';

/**
 * Apply tenant isolation to a database query
 * @param query The database query object
 * @param tenantId The tenant ID
 * @param tenantColumn The column name for tenant ID (default: 'tenant_id')
 * @returns The query with tenant isolation applied
 */
export function applyTenantIsolation(query: any, tenantId: number, tenantColumn = 'tenant_id') {
  if (!query || !tenantId) return query;
  
  // Apply tenant isolation based on query type
  if (typeof query.where === 'function') {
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
export function applyTenantIsolationFromContext(c: Context, query: any, tenantColumn = 'tenant_id') {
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
export function prepareTenantData(data: Record<string, any>, tenantId: number, tenantColumn = 'tenant_id') {
  if (!data || !tenantId) return data;
  
  return {
    ...data,
    [tenantColumn]: tenantId
  };
}

/**
 * Prepare data for insertion with tenant ID from context
 * @param c The Hono context
 * @param data The data to insert
 * @param tenantColumn The column name for tenant ID (default: 'tenant_id')
 * @returns The data with tenant ID added
 */
export function prepareTenantDataFromContext(c: Context, data: Record<string, any>, tenantColumn = 'tenant_id') {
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
export function isResourceOwnedByTenant(resourceTenantId: number | null | undefined, tenantId: number | null | undefined): boolean {
  if (!resourceTenantId || !tenantId) return false;
  return resourceTenantId === tenantId;
}

/**
 * Check if a resource belongs to the tenant in the context
 * @param c The Hono context
 * @param resourceTenantId The tenant ID of the resource
 * @returns True if the resource belongs to the tenant in the context
 */
export function isResourceOwnedByContextTenant(c: Context, resourceTenantId: number | null | undefined): boolean {
  const tenantId = getTenantId(c);
  return isResourceOwnedByTenant(resourceTenantId, tenantId);
}

/**
 * Apply tenant isolation to a query, including system-wide resources (null tenantId)
 * @param query The database query object
 * @param tenantId The tenant ID
 * @param table The table object
 * @param tenantColumn The column name for tenant ID (default: 'tenantId')
 * @returns The query with tenant isolation applied
 */
export function withTenantQuery<T extends { where: Function }>(
  query: T, 
  tenantId: number | undefined | null, 
  table: any, 
  tenantColumn = 'tenantId'
): T {
  if (!query || !tenantId) return query;
  
  // Apply tenant filter: either matches tenantId or is null (system-wide)
  return query.where(
    or(
      eq(table[tenantColumn], tenantId),
      isNull(table[tenantColumn])
    )
  ) as T;
}

/**
 * Apply tenant isolation to a query from context, including system-wide resources
 * @param c The Hono context
 * @param query The database query object
 * @param table The table object
 * @param tenantColumn The column name for tenant ID (default: 'tenantId')
 * @returns The query with tenant isolation applied
 */
export function withTenantQueryFromContext<T extends { where: Function }>(
  c: Context, 
  query: T, 
  table: any, 
  tenantColumn = 'tenantId'
): T {
  const tenantId = getTenantId(c);
  if (!tenantId) return query;
  
  return withTenantQuery(query, tenantId, table, tenantColumn);
} 