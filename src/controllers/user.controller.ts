import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import * as userServiceModule from '../services/user.service';
import * as permissionService from '../services/permission.service';
import { validateRequest } from '../utils/validator';
import { logger } from '../utils/observability';
import type { User } from '../db/schema';
import { db } from '../db';
import { roles, userRoles, tenants, userTenants, users } from '../db/schema';
import { eq, and, gte, or, isNull, lt } from 'drizzle-orm';
import { UserSchema, ErrorSchema, PaginationSchema } from '../utils/openapi';
import { sql } from 'drizzle-orm';
import { userSchema, userResponseSchema, usersResponseSchema, errorResponseSchema, userIdParamSchema, createUserSchema, bulkCreateUsersSchema, updateUserSchema, bulkUpdateUsersSchema, bulkDeleteUsersSchema, assignRolesSchema, checkPermissionsSchema, roleIdParamSchema, successResponseSchema, permissionCheckResponseSchema, addUserToTenantsSchema, removeUserFromTenantsSchema, setPrimaryTenantSchema, getUserTenantsSchema, getUsersByTenantSchema, updateUserTenantSettingsSchema } from '../schemas/user.schema';

const userServiceInstance = new userServiceModule.UserService();

// Schemas are now imported from ../schemas/user.schema.ts

// Get all users with pagination, filtering and sorting
export async function getAllUsers(c: Context) {
  try {
    // Extract query parameters
    const query = c.req.query('q');
    const page = parseInt(c.req.query('page') || '1', 10);
    const limit = parseInt(c.req.query('limit') || '20', 10);
    const sortBy = c.req.query('sortBy') || 'createdAt';
    const sortOrder = c.req.query('sortOrder') === 'asc' ? 'asc' : 'desc';
    const roleFilter = c.req.query('roles')?.split(',') || [];
    const tenantId = c.get('tenantId') as string | undefined;

    // Get users with options
    const result = await userServiceInstance.getAllUsers({
      query,
      page,
      limit,
      sortBy,
      sortOrder: sortOrder as 'asc' | 'desc',
      roles: roleFilter,
      tenantId
    });

    return c.json(result);
  } catch (error) {
    logger.error('Error fetching users:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to fetch users' });
  }
}

// Get user by ID
export async function getUserById(c: Context) {
  try {
    const userId = c.req.param('id');
    
    const user = await userServiceModule.getUserById(userId);
    if (!user) {
      throw new HTTPException(404, { message: 'User not found' });
    }

    // Remove password from response if it exists
    const { password, ...userWithoutPassword } = user as User & { password?: string };
    return c.json(userWithoutPassword);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error fetching user:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to fetch user' });
  }
}

// Create a new user
export async function createUser(c: Context) {
  const { success, data, error } = await validateRequest(c, createUserSchema);
  if (!success || !data) {
    return c.json({ error });
  }

  try {
    // Check if email is already in use
    const existingUser = await userServiceModule.getUserByEmail(data.email);
    if (existingUser) {
      throw new HTTPException(409, { message: 'Email already in use' });
    }

    const newUser = await userServiceModule.createUser(data);
    
    // Remove password from response if it exists
    const { password, ...userWithoutPassword } = newUser as User & { password?: string };
    return c.json(userWithoutPassword);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error creating user:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to create user' });
  }
}

// Bulk create users
export async function bulkCreateUsers(c: Context) {
  const { success, data, error } = await validateRequest(c, bulkCreateUsersSchema);
  if (!success || !data) {
    return c.json({ error });
  }

  try {
    const result = await userServiceInstance.bulkCreateUsers(data.users);
    
    // Remove passwords from successful users
    const sanitizedResult = {
      success: result.success.map(user => {
        const { password, ...userWithoutPassword } = user as User & { password?: string };
        return userWithoutPassword;
      }),
      failed: result.failed
    };
    
    return c.json(sanitizedResult);
  } catch (error) {
    logger.error('Error bulk creating users:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to bulk create users' });
  }
}

// Update a user
export async function updateUser(c: Context) {
  const userId = c.req.param('id');

  const { success, data, error } = await validateRequest(c, updateUserSchema);
  if (!success || !data) {
    return c.json({ error });
  }

  try {
    const updatedUser = await userServiceInstance.updateUser(userId, data);
    if (!updatedUser) {
      throw new HTTPException(404, { message: 'User not found' });
    }

    // Remove password from response if it exists
    const { password, ...userWithoutPassword } = updatedUser as User & { password?: string };
    return c.json(userWithoutPassword);
  } catch (error) {
    if (error instanceof Error && error.message === 'User not found') {
      throw new HTTPException(404, { message: 'User not found' });
    }
    if (error instanceof Error && error.message === 'Email already in use') {
      throw new HTTPException(409, { message: 'Email already in use' });
    }
    logger.error('Error updating user:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to update user' });
  }
}

// Bulk update users
export async function bulkUpdateUsers(c: Context) {
  const { success, data, error } = await validateRequest(c, bulkUpdateUsersSchema);
  if (!success || !data) {
    return c.json({ error });
  }

  try {
    const result = await userServiceInstance.bulkUpdateUsers(data.users);
    
    return c.json(result);
  } catch (error) {
    logger.error('Error bulk updating users:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to bulk update users' });
  }
}

// Delete a user
export async function deleteUser(c: Context) {
  const userId = c.req.param('id');
  if (!userId) {
    throw new HTTPException(400, { message: 'Invalid user ID' });
  }

  try {
    const success = await userServiceInstance.deleteUser(userId);
    
    if (!success) {
      throw new HTTPException(404, { message: 'User not found' });
    }
    
    return c.json({ success: true, message: 'User deleted successfully' });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error deleting user:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to delete user' });
  }
}

// Bulk delete users
export async function bulkDeleteUsers(c: Context) {
  const { success, data, error } = await validateRequest(c, bulkDeleteUsersSchema);
  if (!success || !data) {
    return c.json({ error });
  }

  try {
    const result = await userServiceInstance.bulkDeleteUsers(data.userIds);
    
    return c.json(result);
  } catch (error) {
    logger.error('Error bulk deleting users:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to bulk delete users' });
  }
}

// Get current user
export async function getCurrentUser(c: Context) {
  try {
    const userId = c.get('userId') as string | undefined;
    if (!userId) {
      throw new HTTPException(401, { message: 'Unauthorized' });
    }
    
    const user = await userServiceModule.getUserById(userId);
    if (!user) {
      throw new HTTPException(404, { message: 'User not found' });
    }
    
    // Remove sensitive data
    const { password, ...userWithoutPassword } = user as User & { password?: string };
    
    return c.json(userWithoutPassword);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error getting current user:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get current user' });
  }
}

// Assign roles to a user
export async function assignRolesToUser(c: Context) {
  const userId = c.req.param('id');
  if (!userId) {
    throw new HTTPException(400, { message: 'Invalid user ID' });
  }
  
  const { success, data, error } = await validateRequest(c, z.object({
    roles: z.array(z.string())
  }));
  
  if (!success || !data) {
    return c.json({ error });
  }
  
  try {
    // First, check if user exists
    const user = await userServiceModule.getUserById(userId);
    if (!user) {
      throw new HTTPException(404, { message: 'User not found' });
    }
    
    // Then update roles one by one
    for (const roleName of data.roles) {
      // Find role by name
      const role = await db
        .select()
        .from(roles)
        .where(eq(roles.name, roleName))
        .limit(1)
        .then((rows: any[]) => rows[0]);
      
      if (role) {
        // Assign role to user
        await userServiceInstance.assignRoleToUser(userId, role.id);
      }
    }
    
    return c.json({ success: true, message: 'Roles assigned successfully' });
  } catch (error) {
    logger.error('Error assigning roles to user:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to assign roles' });
  }
}

// Check user permissions
export async function checkUserPermissions(c: Context) {
  const userId = c.req.param('id');
  if (!userId) {
    throw new HTTPException(400, { message: 'Invalid user ID' });
  }
  
  const { success, data, error } = await validateRequest(c, z.object({
    permission: z.string()
  }));
  
  if (!success || !data) {
    return c.json({ error });
  }
  
  try {
    const hasPermission = await permissionService.userHasPermission(
      userId,
      data.permission,
      c.get('tenantId') as string | undefined
    );
    
    return c.json({ 
      success: true, 
      hasPermission,
      permission: data.permission,
      userId
    });
  } catch (error) {
    logger.error('Error checking user permissions:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to check permissions' });
  }
}

// Get users by role
export async function getUsersByRole(c: Context) {
  try {
    const roleName = c.req.param('role');
    if (!roleName) {
      throw new HTTPException(400, { message: 'Role name is required' });
    }
    
    const users = await userServiceModule.getUsersByRole(roleName);
    
    return c.json({ 
      success: true,
      data: users.map(user => {
        const { password, ...userWithoutPassword } = user as User & { password?: string };
        return userWithoutPassword;
      })
    });
  } catch (error) {
    logger.error('Error getting users by role:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get users by role' });
  }
}

/**
 * Get user analytics
 */
export async function getUserAnalytics(c: Context) {
  try {
    const userId = c.req.param('id');
    const tenantId = c.get('tenantId') as string | undefined;
    
    // Get basic user info
    const user = await userServiceInstance.getUserById(userId);
    if (!user) {
      throw new HTTPException(404, { message: 'User not found' });
    }

    // Get user activity metrics
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Get user's tenants
    const userTenantsList = await db
      .select({
        tenant: tenants,
        userTenant: userTenants,
      })
      .from(userTenants)
      .innerJoin(tenants, eq(userTenants.tenantId, tenants.id))
      .where(eq(userTenants.userId, userId));

    // Get user's roles across all tenants
    const userRolesList = await db
      .select({
        role: roles,
        userRole: userRoles,
        tenant: tenants,
      })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .leftJoin(tenants, eq(userRoles.tenantId, tenants.id))
      .where(eq(userRoles.userId, userId));

    // Calculate activity scores
    const activityScore = calculateUserActivityScore(user);
    
    const analytics = {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        active: user.active,
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
        lastActiveAt: user.lastActiveAt,
      },
      tenantMembership: {
        totalTenants: userTenantsList.length,
        primaryTenant: userTenantsList.find(ut => ut.userTenant.isPrimary)?.tenant || null,
        tenants: userTenantsList.map(ut => ({
          id: ut.tenant.id,
          name: ut.tenant.name,
          domain: ut.tenant.domain,
          isPrimary: ut.userTenant.isPrimary,
          status: ut.userTenant.status,
          joinedAt: ut.userTenant.createdAt,
        })),
      },
      roleAssignments: {
        totalRoles: userRolesList.length,
        roles: userRolesList.map(ur => ({
          id: ur.role.id,
          name: ur.role.name,
          description: ur.role.description,
          tenant: ur.tenant ? {
            id: ur.tenant.id,
            name: ur.tenant.name,
            domain: ur.tenant.domain,
          } : null,
          assignedAt: ur.userRole.createdAt,
        })),
      },
      activityMetrics: {
        activityScore,
        lastLogin: user.lastLoginAt,
        lastActivity: user.lastActiveAt,
        failedLoginAttempts: user.failedLoginAttempts,
        isLocked: user.lockedUntil ? new Date(user.lockedUntil) > now : false,
      },
      securityProfile: {
        emailVerified: user.emailVerified,
        mfaEnabled: false, // Would need MFA implementation
        failedLogins: user.failedLoginAttempts || 0,
        accountLocked: user.lockedUntil ? new Date(user.lockedUntil) > now : false,
        passwordLastChanged: user.passwordChangedAt,
        recoveryCodesCount: user.recoveryCodesCount || 0,
      },
    };

    return c.json({ analytics });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error getting user analytics:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId: c.req.param('id')
    });
    throw new HTTPException(500, { message: 'Failed to get user analytics' });
  }
}

/**
 * Calculate user activity score based on various factors
 */
function calculateUserActivityScore(user: any): number {
  let score = 0;
  const now = new Date();
  
  // Base score for active account
  if (user.active) score += 20;
  
  // Email verification bonus
  if (user.emailVerified) score += 10;
  
  // Recent login bonus
  if (user.lastLoginAt) {
    const daysSinceLogin = (now.getTime() - new Date(user.lastLoginAt).getTime()) / (1000 * 60 * 60 * 24);
    if (daysSinceLogin <= 1) score += 30;
    else if (daysSinceLogin <= 7) score += 20;
    else if (daysSinceLogin <= 30) score += 10;
  }
  
  // Recent activity bonus
  if (user.lastActiveAt) {
    const daysSinceActivity = (now.getTime() - new Date(user.lastActiveAt).getTime()) / (1000 * 60 * 60 * 24);
    if (daysSinceActivity <= 1) score += 25;
    else if (daysSinceActivity <= 7) score += 15;
    else if (daysSinceActivity <= 30) score += 5;
  }
  
  // Security penalties
  if (user.failedLoginAttempts > 0) score -= user.failedLoginAttempts * 2;
  if (user.lockedUntil && new Date(user.lockedUntil) > now) score -= 20;
  
  return Math.max(0, Math.min(100, score));
}

/**
 * Get users with activity filtering
 */
export async function getUsersWithActivity(c: Context) {
  try {
    const tenantId = c.get('tenantId') as string | undefined;
    const activityLevel = c.req.query('activity') as 'high' | 'medium' | 'low' | 'inactive';
    const page = parseInt(c.req.query('page') || '1', 10);
    const limit = parseInt(c.req.query('limit') || '20', 10);
    
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    
    let activityFilter;
    
    switch (activityLevel) {
      case 'high':
        activityFilter = gte(users.lastActiveAt, oneDayAgo);
        break;
      case 'medium':
        activityFilter = and(
          gte(users.lastActiveAt, oneWeekAgo),
          lt(users.lastActiveAt, oneDayAgo)
        );
        break;
      case 'low':
        activityFilter = and(
          gte(users.lastActiveAt, oneMonthAgo),
          lt(users.lastActiveAt, oneWeekAgo)
        );
        break;
      case 'inactive':
        activityFilter = or(
          lt(users.lastActiveAt, oneMonthAgo),
          isNull(users.lastActiveAt)
        );
        break;
      default:
        activityFilter = undefined;
    }
    
    // Build query
    let queryResults;
    
    if (tenantId) {
      queryResults = await db
        .select({
          user: users,
          userTenant: userTenants,
        })
        .from(users)
        .innerJoin(userTenants, eq(users.id, userTenants.userId))
        .where(
          and(
            eq(userTenants.tenantId, tenantId),
            activityFilter || sql`true`
          )
        )
        .limit(limit)
        .offset((page - 1) * limit);
    } else {
      queryResults = await db
        .select({
          user: users,
          userTenant: userTenants,
        })
        .from(users)
        .leftJoin(userTenants, eq(users.id, userTenants.userId))
        .where(activityFilter || sql`true`)
        .limit(limit)
        .offset((page - 1) * limit);
    }
    
    // Calculate activity scores
    const usersWithActivity = queryResults.map((result: any) => {
      const user = result.user;
      const activityScore = calculateUserActivityScore(user);
      
      return {
        ...user,
        activityScore,
        // Remove password from response
        password: undefined,
      };
    });
    
    return c.json({
      users: usersWithActivity,
      pagination: {
        page,
        limit,
        total: queryResults.length, // This is approximate, would need separate count query for exact total
      },
      filters: {
        activityLevel,
        tenantId,
      },
    });
  } catch (error) {
    logger.error('Error getting users with activity:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get users with activity' });
  }
}

/**
 * Bulk update user status
 */
export async function bulkUpdateUserStatus(c: Context) {
  try {
    const data = await c.req.json();
    
    if (!data.userIds || !Array.isArray(data.userIds)) {
      return c.json({ error: 'Invalid request: userIds array is required' }, 400);
    }
    
    if (!data.status || !['active', 'inactive', 'suspended'].includes(data.status)) {
      return c.json({ error: 'Invalid status. Must be: active, inactive, or suspended' }, 400);
    }
    
    const results = {
      success: [] as string[],
      failed: [] as Array<{ id: string; error: string }>,
    };
    
    for (const userId of data.userIds) {
      try {
        const updated = await userServiceInstance.updateUser(userId, {
          active: data.status === 'active',
        });
        
        if (updated) {
          results.success.push(userId);
        } else {
          results.failed.push({ id: userId, error: 'User not found' });
        }
      } catch (error) {
        results.failed.push({
          id: userId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
    
    return c.json({
      message: `Bulk status update completed`,
      results,
      summary: {
        total: data.userIds.length,
        successful: results.success.length,
        failed: results.failed.length,
        status: data.status,
      },
    });
  } catch (error) {
    logger.error('Error bulk updating user status:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to bulk update user status' });
  }
}

// Multi-tenant user operations

/**
 * Add user to multiple tenants
 */
export async function addUserToTenants(c: Context) {
  const userId = c.req.param('id');
  const { success, data, error } = await validateRequest(c, addUserToTenantsSchema);
  
  if (!success || !data) {
    return c.json({ error });
  }

  try {
    const result = await userServiceInstance.addUserToTenants(userId, data.tenantIds, {
      primaryTenantId: data.primaryTenantId,
      displayNames: data.displayNames,
      descriptions: data.descriptions,
      colors: data.colors,
      icons: data.icons,
      orders: data.orders,
      attributes: data.attributes,
      status: data.status,
    });

    return c.json(result);
  } catch (error) {
    logger.error('Error adding user to tenants:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId
    });
    throw new HTTPException(500, { message: 'Failed to add user to tenants' });
  }
}

/**
 * Remove user from multiple tenants
 */
export async function removeUserFromTenants(c: Context) {
  const userId = c.req.param('id');
  const { success, data, error } = await validateRequest(c, removeUserFromTenantsSchema);
  
  if (!success || !data) {
    return c.json({ error });
  }

  try {
    const result = await userServiceInstance.removeUserFromTenants(userId, data.tenantIds);
    return c.json(result);
  } catch (error) {
    logger.error('Error removing user from tenants:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId
    });
    throw new HTTPException(500, { message: 'Failed to remove user from tenants' });
  }
}

/**
 * Set user's primary tenant
 */
export async function setPrimaryTenant(c: Context) {
  const userId = c.req.param('id');
  const { success, data, error } = await validateRequest(c, setPrimaryTenantSchema);
  
  if (!success || !data) {
    return c.json({ error });
  }

  try {
    const success = await userServiceInstance.setPrimaryTenant(userId, data.tenantId);
    
    if (!success) {
      throw new HTTPException(400, { message: 'Failed to set primary tenant' });
    }

    return c.json({ success: true, message: 'Primary tenant updated successfully' });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error setting primary tenant:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId
    });
    throw new HTTPException(500, { message: 'Failed to set primary tenant' });
  }
}

/**
 * Get user's tenants with detailed information
 */
export async function getUserTenants(c: Context) {
  const userId = c.req.param('id');

  try {
    const userTenants = await userServiceInstance.getUserTenantsDetailed(userId);
    return c.json({ userTenants });
  } catch (error) {
    logger.error('Error getting user tenants:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId
    });
    throw new HTTPException(500, { message: 'Failed to get user tenants' });
  }
}

/**
 * Get users by tenant with pagination
 */
export async function getUsersByTenant(c: Context) {
  const tenantId = c.req.param('tenantId');
  const page = parseInt(c.req.query('page') || '1', 10);
  const limit = parseInt(c.req.query('limit') || '20', 10);
  const status = c.req.query('status');
  const search = c.req.query('search');

  try {
    const result = await userServiceInstance.getUsersByTenant(tenantId, {
      page,
      limit,
      status: status || undefined,
      search: search || undefined,
    });

    return c.json(result);
  } catch (error) {
    logger.error('Error getting users by tenant:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      tenantId
    });
    throw new HTTPException(500, { message: 'Failed to get users by tenant' });
  }
}

/**
 * Update user tenant settings
 */
export async function updateUserTenantSettings(c: Context) {
  const userId = c.req.param('id');
  const { success, data, error } = await validateRequest(c, updateUserTenantSettingsSchema);
  
  if (!success || !data) {
    return c.json({ error });
  }

  try {
    const success = await userServiceInstance.updateUserTenantSettings(userId, data.tenantId, {
      displayName: data.displayName,
      description: data.description,
      color: data.color,
      icon: data.icon,
      order: data.order,
    });

    if (!success) {
      throw new HTTPException(400, { message: 'Failed to update user tenant settings' });
    }

    return c.json({ success: true, message: 'User tenant settings updated successfully' });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error updating user tenant settings:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId
    });
    throw new HTTPException(500, { message: 'Failed to update user tenant settings' });
  }
}