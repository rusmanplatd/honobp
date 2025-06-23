import * as permissionService from '../services/permission.service';
import { logger } from './observability';

/**
 * Permission check result with details
 */
export interface PermissionCheckResult {
  granted: boolean;
  reason?: string;
  permissions?: string[];
  roles?: string[];
}

/**
 * Check if a user has access to a resource based on complex permission rules
 * @param userId User ID
 * @param resource Resource identifier
 * @param action Action being performed (read, write, delete, etc.)
 * @param context Additional context for conditional permissions
 * @param tenantId Optional tenant ID
 * @returns Permission check result with details
 */
export async function checkResourceAccess(
  userId: string,
  resource: string,
  action: string,
  context: Record<string, any> = {},
  tenantId?: number
): Promise<PermissionCheckResult> {
  try {
    // Build permission strings to check
    const permissionsToCheck = [
      `${resource}:${action}`,        // e.g., "files:read"
      `${resource}:admin`,            // Resource admin can do anything
      `admin:${resource}`,            // Alternative admin syntax
      'admin:all'                     // Superadmin can do anything
    ];
    
    // Check if user has any of these permissions directly
    const hasDirectPermission = await permissionService.userHasAnyPermission(
      userId, 
      permissionsToCheck, 
      tenantId
    );
    
    if (hasDirectPermission) {
      // Get the specific permissions the user has
      const allUserPermissions = await permissionService.getAllPermissionsForUser(userId, tenantId);
      const matchingPermissions = allUserPermissions
        .filter(p => permissionsToCheck.some(perm => 
          permissionService.permissionMatchesPattern(perm, p.name)
        ))
        .map(p => p.name);
      
      return {
        granted: true,
        reason: 'direct_permission',
        permissions: matchingPermissions
      };
    }
    
    // Check for conditional permissions
    const hasConditionalPermission = await permissionService.userHasConditionalPermission(
      userId,
      `${resource}:${action}`,
      context,
      tenantId
    );
    
    if (hasConditionalPermission) {
      return {
        granted: true,
        reason: 'conditional_permission'
      };
    }
    
    // Check for role-based access
    const userRoles = await permissionService.getUserRoles(userId);
    
    // Check for specific roles that might grant access
    const adminRoles = ['admin', 'superadmin', `${resource}_admin`];
    const hasAdminRole = userRoles.some((role: string) => adminRoles.includes(role.toLowerCase()));
    
    if (hasAdminRole) {
      const matchingRoles = userRoles.filter((role: string) => 
        adminRoles.includes(role.toLowerCase())
      );
      
      return {
        granted: true,
        reason: 'admin_role',
        roles: matchingRoles
      };
    }
    
    // Check for ownership-based access
    if (context['ownerId'] && context['ownerId'] === userId) {
      // Check if owner permission exists
      const ownershipPermission = `${resource}:${action}:own`;
      const hasOwnerPermission = await permissionService.userHasPermission(
        userId,
        ownershipPermission,
        tenantId
      );
      
      if (hasOwnerPermission) {
        return {
          granted: true,
          reason: 'ownership',
          permissions: [ownershipPermission]
        };
      }
    }
    
    // Access denied
    return {
      granted: false,
      reason: 'no_permission'
    };
  } catch (error) {
    logger.error('Error checking resource access', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      resource,
      action,
      tenantId
    });
    
    return {
      granted: false,
      reason: 'error'
    };
  }
}

/**
 * Check if a user can perform an action on a resource owned by another user
 * @param userId User ID
 * @param ownerId Resource owner ID
 * @param resource Resource identifier
 * @param action Action being performed
 * @param tenantId Optional tenant ID
 * @returns Permission check result
 */
export async function checkCrossUserAccess(
  userId: string,
  ownerId: string,
  resource: string,
  action: string,
  tenantId?: string
): Promise<PermissionCheckResult> {
  // If the user is the owner, use simple ownership check
  if (userId === ownerId) {
    return checkResourceAccess(
      userId,
      resource,
      action,
      { ownerId },
      tenantId
    );
  }
  
  // Check for cross-user permissions
  const crossUserPermission = `${resource}:${action}:others`;
  const hasCrossUserPermission = await permissionService.userHasPermission(
    userId,
    crossUserPermission,
    tenantId
  );
  
  if (hasCrossUserPermission) {
    return {
      granted: true,
      reason: 'cross_user_permission',
      permissions: [crossUserPermission]
    };
  }
  
  // Check for admin permissions as fallback
  return checkResourceAccess(
    userId,
    resource,
    action,
    { ownerId },
    tenantId
  );
}

/**
 * Check if a user can perform an action on a resource in a different tenant
 * @param userId User ID
 * @param userTenantId User's current tenant ID
 * @param resourceTenantId Resource tenant ID
 * @param resource Resource identifier
 * @param action Action being performed
 * @returns Permission check result
 */
export async function checkCrossTenantAccess(
  userId: string,
  userTenantId: string,
  resourceTenantId: string,
  resource: string,
  action: string
): Promise<PermissionCheckResult> {
  // If same tenant, use regular permission check
  if (userTenantId === resourceTenantId) {
    return checkResourceAccess(
      userId,
      resource,
      action,
      {},
      userTenantId
    );
  }
  
  // Check for cross-tenant permissions
  const crossTenantPermission = `${resource}:${action}:cross-tenant`;
  const hasCrossTenantPermission = await permissionService.userHasPermission(
    userId,
    crossTenantPermission,
    userTenantId
  );
  
  if (hasCrossTenantPermission) {
    return {
      granted: true,
      reason: 'cross_tenant_permission',
      permissions: [crossTenantPermission]
    };
  }
  
  // Check for global admin as fallback
  const isGlobalAdmin = await permissionService.userHasPermission(
    userId,
    'admin:all',
    userTenantId
  );
  
  if (isGlobalAdmin) {
    return {
      granted: true,
      reason: 'global_admin',
      permissions: ['admin:all']
    };
  }
  
  return {
    granted: false,
    reason: 'cross_tenant_denied'
  };
} 