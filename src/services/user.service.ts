import { db } from '../db';
import { users, roles, permissions, userRoles, rolePermissions, userPermissions, mfaSettings, userTenants, tenants } from '../db/schema';
import { eq, and, or, like, ilike, sql, desc, asc, inArray, isNull, ne } from 'drizzle-orm';
import { hash, compare } from 'bcryptjs';
import * as permissionService from './permission.service';
import { clearUserPermissionCache } from '../utils/permissionCache';
import { logger } from '../utils/observability';
import { getUserPrimaryTenant } from '../utils/tenantUtils';
import { hashPassword } from '../utils/auth';
import type { User, NewUser } from '../db/schema';
import { ulid } from 'ulid';
import { 
  clearPermissionCache, 
  getUserPermissionsFromCache, 
  cacheUserPermissions, 
  clearUserRolesCache,
  hasPermissionInCache,
  cachePermissionResult,
  hasRoleInCache
} from '../utils/permissionCache';

/**
 * Get all users with their roles
 */
export async function getAllUsers(): Promise<(User & { roles?: string[] })[]> {
  try {
    // Get all users
    const usersList = await db.select().from(users);
    
    // Get roles for each user
    const usersWithRoles = await Promise.all(
      usersList.map(async (user) => {
        const userRoleNames = await permissionService.getUserRoles(user.id);
        return {
          ...user,
          roles: userRoleNames,
        };
      })
    );
    
    return usersWithRoles;
  } catch (error) {
    logger.error('Error getting all users:', { error });
    throw error;
  }
}

/**
 * Get user by ID with roles
 */
export async function getUserById(userId: string): Promise<(User & { roles?: string[], permissions?: string[] }) | null> {
  try {
    // Get user
    const user = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
      .then(rows => rows[0] || null);
    
    if (!user) {
      return null;
    }
    
    // Get user roles
    const userRoleNames = await permissionService.getUserRoles(userId);
    
    // Get user permissions
    const userPermissions = await permissionService.getUserPermissions(userId);
    
    return {
      ...user,
      roles: userRoleNames,
      permissions: userPermissions,
    };
  } catch (error) {
    logger.error('Error getting user by ID:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId
    });
    throw error;
  }
}

/**
 * Get user by email
 */
export async function getUserByEmail(email: string, tenantId?: string): Promise<User | null> {
  try {
    if (!tenantId) {
      // Get user by email without tenant filter
      const user = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1)
        .then(rows => rows[0] || null);
      
      return user;
    }
    
    // Get user by email with tenant filter
    const result = await db
      .select({
        user: users,
      })
      .from(users)
      .innerJoin(userTenants, and(
        eq(users.id, userTenants.userId),
        eq(userTenants.tenantId, tenantId)
      ))
      .where(eq(users.email, email))
      .limit(1);
    
    return result.length > 0 ? result[0].user : null;
  } catch (error) {
    logger.error('Error getting user by email:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      email,
      tenantId
    });
    return null;
  }
}

/**
 * Create a new user
 */
export async function createUser(userData: { 
  name: string; 
  email: string; 
  password?: string; 
  roles?: string[];
  tenantId?: string;
}): Promise<User | null> {
  try {
    // Check if email is already taken
    const existingUser = await getUserByEmail(userData.email, userData.tenantId);
    if (existingUser) {
      throw new Error('Email already in use');
    }
    
    // Prepare user data
    const newUserData: NewUser = {
      name: userData.name,
      email: userData.email,
    };
    
    // Add password if provided
    if (userData.password) {
      newUserData.password = await hashPassword(userData.password);
    }
    
    // Create user
    const newUser = await db
      .insert(users)
      .values(newUserData)
      .returning()
      .then(rows => rows[0]);
    
    if (!newUser) {
      throw new Error('Failed to create user');
    }
    
    // Add user to tenant if provided
    if (userData.tenantId) {
      await db.insert(userTenants).values({
        userId: newUser.id,
        tenantId: userData.tenantId,
        isPrimary: true
      });
    }
    
    // Assign roles if provided
    if (userData.roles && userData.roles.length > 0 && userData.tenantId) {
      for (const roleName of userData.roles) {
        // Find role by name
        const role = await db
          .select()
          .from(roles)
          .where(
            and(
              eq(roles.name, roleName),
              eq(roles.tenantId, userData.tenantId)
            )
          )
          .limit(1)
          .then(rows => rows[0]);
        
        if (role) {
          // Assign role to user
          await db.insert(userRoles).values({
            userId: newUser.id,
            roleId: role.id,
            tenantId: userData.tenantId
          });
        }
      }
    }
    
    return newUser;
  } catch (error) {
    logger.error('Error creating user:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userData
    });
    throw error;
  }
}

/**
 * Update a user
 */
export async function updateUser(
  userId: string, 
  userData: { 
    name?: string; 
    email?: string; 
    password?: string; 
    roles?: string[];
    active?: boolean;
    emailVerified?: boolean;
  }
): Promise<User | null> {
  try {
    // Check if user exists
    const existingUser = await getUserById(userId);
    if (!existingUser) {
      throw new Error('User not found');
    }
    
    // Prepare update data
    const updateData: Partial<User> = {};
    
    if (userData.name !== undefined) {
      updateData.name = userData.name;
    }
    
    if (userData.email !== undefined) {
      // Check if email is already taken by another user
      const emailExists = await db
        .select()
        .from(users)
        .where(and(eq(users.email, userData.email), ne(users.id, userId)))
        .limit(1);
      
      if (emailExists.length > 0) {
        throw new Error('Email already in use');
      }
      
      updateData.email = userData.email;
    }
    
    if (userData.password !== undefined) {
      updateData.password = await hashPassword(userData.password);
      updateData.passwordChangedAt = new Date();
    }
    
    if (userData.active !== undefined) {
      updateData.active = userData.active;
    }
    
    if (userData.emailVerified !== undefined) {
      updateData.emailVerified = userData.emailVerified;
    }
    
    // Update timestamp
    updateData.updatedAt = new Date();
    
    // Update user
    const updatedUser = await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, userId))
      .returning()
      .then(rows => rows[0]);
    
    if (!updatedUser) {
      throw new Error('Failed to update user');
    }
    
    // Update roles if provided
    if (userData.roles && Array.isArray(userData.roles)) {
      // Get user's primary tenant
      const primaryTenant = await getUserPrimaryTenant(userId);
      
      if (primaryTenant) {
        // Get existing roles
        const existingRoles = await db
          .select({
            role: roles,
          })
          .from(userRoles)
          .innerJoin(roles, eq(userRoles.roleId, roles.id))
          .where(
            and(
              eq(userRoles.userId, userId),
              eq(userRoles.tenantId, primaryTenant.id)
            )
          );
        
        const existingRoleNames = existingRoles.map(r => r.role.name);
        
        // Roles to add
        const rolesToAdd = userData.roles.filter(r => !existingRoleNames.includes(r));
        
        // Roles to remove
        const rolesToRemove = existingRoleNames.filter(r => !userData.roles!.includes(r));
        
        // Add new roles
        for (const roleName of rolesToAdd) {
          const role = await db
            .select()
            .from(roles)
            .where(
              and(
                eq(roles.name, roleName),
                eq(roles.tenantId, primaryTenant.id)
              )
            )
            .limit(1)
            .then(rows => rows[0]);
          
          if (role) {
            await db.insert(userRoles).values({
              userId,
              roleId: role.id,
              tenantId: primaryTenant.id,
              grantedAt: new Date()
            });
          }
        }
        
        // Remove roles
        for (const roleName of rolesToRemove) {
          const role = existingRoles.find(r => r.role.name === roleName);
          
          if (role) {
            await db
              .delete(userRoles)
              .where(
                and(
                  eq(userRoles.userId, userId),
                  eq(userRoles.roleId, role.role.id),
                  eq(userRoles.tenantId, primaryTenant.id)
                )
              );
          }
        }
        
        // Clear permission cache
        await clearUserPermissionCache(userId, primaryTenant.id);
      }
    }
    
    return updatedUser;
  } catch (error) {
    logger.error('Error updating user:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      userData
    });
    throw error;
  }
}

/**
 * Delete a user
 */
export async function deleteUser(id: string): Promise<boolean> {
  try {
    // Check if user exists
    const existingUser = await getUserById(id);
    if (!existingUser) {
      throw new Error('User not found');
    }
    
    // Delete user
    const result = await db
      .delete(users)
      .where(eq(users.id, id))
      .returning();
    
    // Clear permission cache
    await clearUserPermissionCache(id);
    await clearUserRolesCache(id);
    
    return result.length > 0;
  } catch (error) {
    logger.error('Error deleting user:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId: id
    });
    throw error;
  }
}

/**
 * Check if a user has direct permission (not through roles)
 */
export async function hasDirectPermission(userId: string, permissionName: string): Promise<boolean> {
  return permissionService.hasPermission(userId, permissionName);
}

/**
 * Assign multiple roles to a user
 */
export async function assignRolesToUser(userId: string, roleNames: string[]): Promise<boolean> {
  return permissionService.syncRoles(userId, roleNames);
}

/**
 * Get users with a specific role
 */
export async function getUsersByRole(roleName: string): Promise<User[]> {
  try {
    // Find the role
    const role = await db
      .select()
      .from(roles)
      .where(eq(roles.name, roleName))
      .limit(1)
      .then(rows => rows[0]);
    
    if (!role) {
      return [];
    }
    
    // Get users with this role
    const usersWithRole = await db
      .select({
        user: users,
      })
      .from(userRoles)
      .innerJoin(users, eq(userRoles.userId, users.id))
      .where(eq(userRoles.roleId, role.id));
    
    return usersWithRole.map(entry => entry.user);
  } catch (error) {
    logger.error('Error getting users by role:', { error, roleName });
    throw error;
  }
}

/**
 * Get users with a specific permission
 */
export async function getUsersByPermission(permissionName: string): Promise<User[]> {
  try {
    // This is more complex as permissions are assigned to roles, not users directly
    // First, we need to find all users and check each one
    const allUsers = await db.select().from(users);
    
    // Filter users who have the permission
    const usersWithPermission = await Promise.all(
      allUsers.map(async (user) => {
        const hasPermission = await permissionService.hasPermission(user.id, permissionName);
        return hasPermission ? user : null;
      })
    );
    
    return usersWithPermission.filter(Boolean) as User[];
  } catch (error) {
    logger.error('Error getting users by permission:', { error, permissionName });
    throw error;
  }
}

// User search options interface
export interface UserSearchOptions {
  query?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  roles?: string[];
  tenantId?: string;
}

// User interface for service operations
export interface UserData {
  id: string;
  name: string;
  email: string;
  tenantIds?: string[];
  primaryTenantId?: string | null;
  externalId?: string | null;
  externalProvider?: string | null;
  emailVerified: boolean;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class UserService {
  /**
   * Get all users with pagination, filtering and sorting
   */
  async getAllUsers(options: UserSearchOptions = {}) {
    try {
      const { query, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'desc', roles: roleFilter = [], tenantId } = options;
      
      // Calculate offset
      const offset = (page - 1) * limit;
      
      // Start building the query
      let query_builder = db
        .select({
          user: users,
        })
        .from(users);
      
      // Apply tenant filter if provided
      if (tenantId) {
        query_builder = query_builder
          .innerJoin(userTenants, and(
            eq(users.id, userTenants.userId),
            eq(userTenants.tenantId, tenantId)
          ));
      }
      
      // Apply search filter if provided
      if (query) {
        query_builder = query_builder.where(
          or(
            like(users.name, `%${query}%`),
            like(users.email, `%${query}%`)
          )
        );
      }
      
      // Apply role filter if provided
      if (roleFilter.length > 0) {
        // Get role IDs for the provided role names
        const roleRecords = await db
          .select()
          .from(roles)
          .where(inArray(roles.name, roleFilter));
        
        const roleIds = roleRecords.map(role => role.id);
        
        if (roleIds.length > 0) {
          // Add subquery to filter users by role
          query_builder = query_builder
            .where(
              inArray(
                users.id,
                db
                  .select({ userId: userRoles.userId })
                  .from(userRoles)
                  .where(inArray(userRoles.roleId, roleIds))
              )
            );
        }
      }
      
      // Apply sorting
      if (sortBy && sortOrder) {
        const sortColumn = sortBy as keyof typeof users.$inferSelect;
        
        if (sortColumn in users) {
          if (sortOrder === 'asc') {
            query_builder = query_builder.orderBy(asc(users[sortColumn]));
          } else {
            query_builder = query_builder.orderBy(desc(users[sortColumn]));
          }
        }
      }
      
      // Count total records for pagination
      const countQuery = db
        .select({ count: sql<number>`count(*)` })
        .from(users);
      
      // Apply the same filters to count query
      if (query) {
        countQuery.where(
          or(
            like(users.name, `%${query}%`),
            like(users.email, `%${query}%`)
          )
        );
      }
      
      // Get total count
      const countResult = await countQuery;
      const totalCount = countResult[0]?.count || 0;
      
      // Apply pagination
      query_builder = query_builder
        .limit(limit)
        .offset(offset);
      
      // Execute the query
      const result = await query_builder;
      
      // Extract users from the result
      const usersList = result.map(r => r.user);
      
      // Get roles for each user
      const usersWithRoles = await Promise.all(
        usersList.map(async (user) => {
          const userRoleNames = await this.getUserRoles(user.id);
          return {
            ...user,
            roleNames: userRoleNames,
          };
        })
      );
      
      // Calculate pagination metadata
      const totalPages = Math.ceil(totalCount / limit);
      const hasNextPage = page < totalPages;
      const hasPrevPage = page > 1;
      
      return {
        success: true,
        data: usersWithRoles,
        pagination: {
          page,
          limit,
          totalCount,
          totalPages,
          hasNextPage,
          hasPrevPage,
        },
      };
    } catch (error) {
      logger.error('Error getting all users:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        options
      });
      throw error;
    }
  }

  /**
   * Get user by ID
   */
  async getUserById(id: string): Promise<User | null> {
    try {
      // Get user from database
      const user = await db
        .select()
        .from(users)
        .where(eq(users.id, id))
        .limit(1)
        .then(rows => rows[0] || null);
      
      if (!user) {
        return null;
      }
      
      // Get user roles
      const userRolesList = await db
        .select({
          role: roles,
        })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .where(eq(userRoles.userId, id));
      
      // Get user tenants
      const userTenantsList = await db
        .select({
          tenantId: userTenants.tenantId,
          isPrimary: userTenants.isPrimary,
        })
        .from(userTenants)
        .where(eq(userTenants.userId, id));
      
      // Prepare the response
      const userWithRoles = {
        ...user,
        roleNames: userRolesList.map(ur => ur.role.name),
        tenantIds: userTenantsList.map(ut => ut.tenantId),
        primaryTenantId: userTenantsList.find(ut => ut.isPrimary)?.tenantId || null,
      };
      
      return userWithRoles;
    } catch (error) {
      logger.error('Error getting user by ID:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId: id
      });
      return null;
    }
  }

  /**
   * Get user by email, optionally filtered by tenant
   */
  async getUserByEmail(email: string, tenantId?: string): Promise<User | null> {
    try {
      if (!tenantId) {
        // Get user by email without tenant filter
        const user = await db
          .select()
          .from(users)
          .where(eq(users.email, email))
          .limit(1)
          .then(rows => rows[0] || null);
        
        return user;
      }
      
      // Get user by email with tenant filter
      const result = await db
        .select({
          user: users,
        })
        .from(users)
        .innerJoin(userTenants, and(
          eq(users.id, userTenants.userId),
          eq(userTenants.tenantId, tenantId)
        ))
        .where(eq(users.email, email))
        .limit(1);
      
      return result.length > 0 ? result[0].user : null;
    } catch (error) {
      logger.error('Error getting user by email:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        email,
        tenantId
      });
      return null;
    }
  }

  /**
   * Create a new user
   */
  async createUser(data: {
    name: string;
    email: string;
    password?: string;
    tenantId?: string;
    externalId?: string;
    externalProvider?: string;
    emailVerified?: boolean;
    passwordChangedAt?: Date;
  }): Promise<User> {
    try {
      // Check if email is already taken
      const existingUser = await this.getUserByEmail(data.email, data.tenantId);
      if (existingUser) {
        throw new Error('Email already in use');
      }
      
      // Prepare user data
      const newUserData: Omit<typeof users.$inferInsert, "id"> = {
        name: data.name,
        email: data.email,
        externalId: data.externalId || null,
        externalProvider: data.externalProvider || null,
        emailVerified: data.emailVerified !== undefined ? data.emailVerified : false,
        passwordChangedAt: data.passwordChangedAt || null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      
      // Add password if provided
      if (data.password) {
        newUserData.password = await hashPassword(data.password);
      }
      
      // Create user
      const newUser = await db
        .insert(users)
        .values(newUserData)
        .returning();
      
      if (!newUser || newUser.length === 0) {
        throw new Error('Failed to create user');
      }
      
      const createdUser = newUser[0];
      
      // Add user to tenant if provided
      if (data.tenantId) {
        await db.insert(userTenants).values({
          userId: createdUser.id,
          tenantId: data.tenantId,
          isPrimary: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
      
      return createdUser;
    } catch (error) {
      logger.error('Error creating user:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        data
      });
      throw error;
    }
  }

  /**
   * Get user tenants with attributes
   */
  async getUserTenants(userId: string): Promise<any[]> {
    try {
      // Get user's tenants
      const userTenantsList = await db
        .select({
          tenant: tenants,
          userTenant: userTenants
        })
        .from(userTenants)
        .innerJoin(tenants, eq(userTenants.tenantId, tenants.id))
        .where(eq(userTenants.userId, userId));
      
      return userTenantsList.map(ut => ({
        id: ut.tenant.id,
        name: ut.tenant.name,
        domain: ut.tenant.domain,
        status: ut.tenant.status,
        isPrimary: ut.userTenant.isPrimary,
        displayName: ut.userTenant.displayName,
        description: ut.userTenant.description,
        color: ut.userTenant.color,
        icon: ut.userTenant.icon,
        order: ut.userTenant.order,
        attributes: ut.userTenant.attributes || {},
        userStatus: ut.userTenant.status,
        createdAt: ut.userTenant.createdAt,
        updatedAt: ut.userTenant.updatedAt
      }));
    } catch (error) {
      logger.error('Error getting user tenants', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId
      });
      return [];
    }
  }

  /**
   * Add user to tenant with attributes
   */
  async addUserToTenant(userId: string, tenantId: string, options: {
    isPrimary?: boolean;
    displayName?: string;
    description?: string;
    color?: string;
    icon?: string;
    order?: number;
    attributes?: Record<string, any>;
    status?: string;
  } = {}): Promise<boolean> {
    try {
      // Check if user exists
      const user = await this.getUserById(userId);
      if (!user) {
        return false;
      }
      
      // Check if tenant exists
      const tenant = await db
        .select()
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .limit(1)
        .then(rows => rows[0]);
      
      if (!tenant) {
        return false;
      }
      
      // Check if user is already in tenant
      const existingUserTenant = await db
        .select()
        .from(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId)
          )
        )
        .limit(1);
      
      if (existingUserTenant.length > 0) {
        // Update existing user-tenant relationship
        await db
          .update(userTenants)
          .set({
            isPrimary: options.isPrimary !== undefined ? options.isPrimary : existingUserTenant[0].isPrimary,
            displayName: options.displayName || existingUserTenant[0].displayName,
            description: options.description || existingUserTenant[0].description,
            color: options.color || existingUserTenant[0].color,
            icon: options.icon || existingUserTenant[0].icon,
            order: options.order !== undefined ? options.order : existingUserTenant[0].order,
            attributes: options.attributes || existingUserTenant[0].attributes,
            status: options.status || existingUserTenant[0].status,
            updatedAt: new Date()
          })
          .where(
            and(
              eq(userTenants.userId, userId),
              eq(userTenants.tenantId, tenantId)
            )
          );
        
        return true;
      }
      
      // If this is the user's first tenant, make it primary by default
      const userTenantsCount = await db
        .select({ count: sql<number>`count(*)` })
        .from(userTenants)
        .where(eq(userTenants.userId, userId));
      
      const isPrimary = options.isPrimary !== undefined ? options.isPrimary : userTenantsCount[0].count === 0;
      
      // Add user to tenant
      await db
        .insert(userTenants)
        .values({
          userId,
          tenantId,
          isPrimary,
          displayName: options.displayName,
          description: options.description,
          color: options.color,
          icon: options.icon,
          order: options.order,
          attributes: options.attributes || {},
          status: options.status || 'active'
        });
      
      // If this tenant is set as primary, update other tenants
      if (isPrimary) {
        await db
          .update(userTenants)
          .set({ isPrimary: false })
          .where(
            and(
              eq(userTenants.userId, userId),
              ne(userTenants.tenantId, tenantId)
            )
          );
      }
      
      return true;
    } catch (error) {
      logger.error('Error adding user to tenant', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return false;
    }
  }

  /**
   * Update user tenant attributes
   */
  async updateUserTenantAttributes(userId: string, tenantId: string, attributes: Record<string, any>): Promise<boolean> {
    try {
      // Check if user-tenant relationship exists
      const existingUserTenant = await db
        .select()
        .from(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId)
          )
        )
        .limit(1);
      
      if (existingUserTenant.length === 0) {
        return false;
      }
      
      // Get current attributes
      const currentAttributes = existingUserTenant[0].attributes || {};
      
      // Merge attributes
      const updatedAttributes = {
        ...currentAttributes,
        ...attributes
      };
      
      // Update user-tenant relationship
      await db
        .update(userTenants)
        .set({
          attributes: updatedAttributes,
          updatedAt: new Date()
        })
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId)
          )
        );
      
      return true;
    } catch (error) {
      logger.error('Error updating user tenant attributes', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return false;
    }
  }

  /**
   * Get user tenant attributes
   */
  async getUserTenantAttributes(userId: string, tenantId: string): Promise<Record<string, any> | null> {
    try {
      // Get user-tenant relationship
      const userTenant = await db
        .select()
        .from(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId)
          )
        )
        .limit(1)
        .then(rows => rows[0] || null);
      
      if (!userTenant) {
        return null;
      }
      
      return userTenant.attributes || {};
    } catch (error) {
      logger.error('Error getting user tenant attributes', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return null;
    }
  }

  /**
   * Update user tenant status
   */
  async updateUserTenantStatus(userId: string, tenantId: string, status: string): Promise<boolean> {
    try {
      // Check if user-tenant relationship exists
      const existingUserTenant = await db
        .select()
        .from(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId)
          )
        )
        .limit(1);
      
      if (existingUserTenant.length === 0) {
        return false;
      }
      
      // Update user-tenant relationship
      await db
        .update(userTenants)
        .set({
          status,
          updatedAt: new Date()
        })
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId)
          )
        );
      
      return true;
    } catch (error) {
      logger.error('Error updating user tenant status', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return false;
    }
  }

  /**
   * Get all tenants for a user
   */
  async getUserTenants(userId: string): Promise<{ tenantId: string; isPrimary: boolean }[]> {
    try {
      const result = await db
        .select({ 
          tenantId: userTenants.tenantId,
          isPrimary: userTenants.isPrimary
        })
        .from(userTenants)
        .where(eq(userTenants.userId, userId));
      
      return result;
    } catch (error) {
      logger.error('Error getting user tenants', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId
      });
      return [];
    }
  }

  /**
   * Create multiple users in bulk
   */
  async bulkCreateUsers(users: Array<Omit<any, 'createdAt' | 'updatedAt'> & { roles?: string[] }>): Promise<{ success: any[]; failed: Array<{ email: string; reason: string }> }> {
    const results = {
      success: [] as any[],
      failed: [] as Array<{ email: string; reason: string }>
    };
    
    for (const userData of users) {
      try {
        // Check if email is already taken
        const existingUser = await this.getUserByEmail(userData.email, userData.tenantId);
        if (existingUser) {
          results.failed.push({ email: userData.email, reason: 'Email already in use' });
          continue;
        }
        
        const newUser = await this.createUser(userData);
        results.success.push(newUser);
      } catch (error) {
        results.failed.push({ 
          email: userData.email, 
          reason: error instanceof Error ? error.message : 'Unknown error' 
        });
      }
    }
    
    return results;
  }

  /**
   * Update a user
   */
  async updateUser(id: string, data: Partial<Omit<any, 'createdAt' | 'updatedAt'>> & { roles?: string[] }): Promise<User | null> {
    try {
      // Check if user exists
      const existingUser = await this.getUserById(id);
      if (!existingUser) {
        throw new Error('User not found');
      }
      
      // Prepare update data
      const updateData: Partial<typeof users.$inferInsert> = {
        updatedAt: new Date(),
      };
      
      if (data.name !== undefined) {
        updateData.name = data.name;
      }
      
      if (data.email !== undefined) {
        // Check if email is already taken by another user
        const emailExists = await db
          .select()
          .from(users)
          .where(and(eq(users.email, data.email), ne(users.id, id)))
          .limit(1);
        
        if (emailExists.length > 0) {
          throw new Error('Email already in use');
        }
        
        updateData.email = data.email;
      }
      
      if (data.password !== undefined) {
        updateData.password = await hashPassword(data.password);
        updateData.passwordChangedAt = new Date();
      }
      
      if (data.active !== undefined) {
        updateData.active = data.active;
      }
      
      if (data.emailVerified !== undefined) {
        updateData.emailVerified = data.emailVerified;
      }
      
      if (data.externalId !== undefined) {
        updateData.externalId = data.externalId;
      }
      
      if (data.externalProvider !== undefined) {
        updateData.externalProvider = data.externalProvider;
      }
      
      // Update user
      const updatedUser = await db
        .update(users)
        .set(updateData)
        .where(eq(users.id, id))
        .returning();
      
      if (!updatedUser || updatedUser.length === 0) {
        return null;
      }
      
      // Update roles if provided
      if (data.roles && Array.isArray(data.roles)) {
        await this.syncUserRoles(id, data.roles);
      }
      
      // Get updated user with roles
      return await this.getUserById(id);
    } catch (error) {
      logger.error('Error updating user:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId: id,
        data
      });
      throw error;
    }
  }

  // Helper method to sync user roles
  async syncUserRoles(userId: string, roleNames: string[]): Promise<void> {
    try {
      // Get role IDs for the provided role names
      const roleRecords = await db
        .select()
        .from(roles)
        .where(inArray(roles.name, roleNames));
      
      const roleIds = roleRecords.map(role => role.id);
      
      // Get current user roles
      const currentUserRoles = await db
        .select()
        .from(userRoles)
        .where(eq(userRoles.userId, userId));
      
      const currentRoleIds = currentUserRoles.map(ur => ur.roleId);
      
      // Roles to add (in roleIds but not in currentRoleIds)
      const rolesToAdd = roleIds.filter(id => !currentRoleIds.includes(id));
      
      // Roles to remove (in currentRoleIds but not in roleIds)
      const rolesToRemove = currentRoleIds.filter(id => !roleIds.includes(id));
      
      // Add new roles
      if (rolesToAdd.length > 0) {
        for (const roleId of rolesToAdd) {
          await db.insert(userRoles).values({
            userId,
            roleId,
            grantedAt: new Date(),
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
      }
      
      // Remove roles
      if (rolesToRemove.length > 0) {
        await db
          .delete(userRoles)
          .where(
            and(
              eq(userRoles.userId, userId),
              inArray(userRoles.roleId, rolesToRemove)
            )
          );
      }
      
      // Clear role cache
      await clearUserRolesCache(userId);
    } catch (error) {
      logger.error('Error syncing user roles:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        roleNames
      });
      throw error;
    }
  }

  /**
   * Bulk update users
   */
  async bulkUpdateUsers(updates: Array<{ id: string; data: Partial<Omit<any, 'createdAt' | 'updatedAt'>> & { roles?: string[] } }>): Promise<{ success: any[]; failed: Array<{ id: string; reason: string }> }> {
    const results = {
      success: [] as any[],
      failed: [] as Array<{ id: string; reason: string }>
    };
    
    for (const update of updates) {
      try {
        const updatedUser = await this.updateUser(update.id, update.data);
        if (updatedUser) {
          results.success.push(updatedUser);
        } else {
          results.failed.push({ id: update.id, reason: 'User not found' });
        }
      } catch (error) {
        results.failed.push({ 
          id: update.id, 
          reason: error instanceof Error ? error.message : 'Unknown error' 
        });
      }
    }
    
    return results;
  }

  /**
   * Delete a user
   */
  async deleteUser(id: string): Promise<boolean> {
    try {
      // Check if user exists
      const existingUser = await getUserById(id);
      if (!existingUser) {
        throw new Error('User not found');
      }
      
      // Delete user
      const result = await db
        .delete(users)
        .where(eq(users.id, id))
        .returning();
      
      // Clear permission cache
      await clearUserPermissionCache(id);
      await clearUserRolesCache(id);
      
      return result.length > 0;
    } catch (error) {
      logger.error('Error deleting user:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId: id
      });
      throw error;
    }
  }

  /**
   * Bulk delete users
   */
  async bulkDeleteUsers(ids: string[]): Promise<{ success: string[]; failed: Array<{ id: string; reason: string }> }> {
    const results = {
      success: [] as string[],
      failed: [] as Array<{ id: string; reason: string }>
    };
    
    for (const id of ids) {
      try {
        const success = await this.deleteUser(id);
        if (success) {
          results.success.push(id);
        } else {
          results.failed.push({ id, reason: 'User not found' });
        }
      } catch (error) {
        results.failed.push({ 
          id, 
          reason: error instanceof Error ? error.message : 'Unknown error' 
        });
      }
    }
    
    return results;
  }

  /**
   * Verify password
   */
  async verifyPassword(email: string, password: string, tenantId?: string): Promise<boolean> {
    try {
      const user = await this.getUserByEmail(email, tenantId);
      if (!user || !user.password) {
        return false;
      }
      
      return await compare(password, user.password);
    } catch (error) {
      logger.error('Error verifying password', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        email
      });
      return false;
    }
  }

  /**
   * Verify credentials and return user
   */
  async verifyCredentials(email: string, password: string, tenantId?: string): Promise<User | null> {
    try {
      const user = await this.getUserByEmail(email, tenantId);
      if (!user || !user.password) {
        return null;
      }
      
      const isValid = await compare(password, user.password);
      if (!isValid) {
        return null;
      }
      
      return user;
    } catch (error) {
      logger.error('Error verifying credentials', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        email
      });
      return null;
    }
  }

  /**
   * Assign role to user
   */
  async assignRoleToUser(userId: string, roleId: string): Promise<boolean> {
    try {
      // Check if user exists
      const user = await this.getUserById(userId);
      if (!user) {
        return false;
      }
      
      // Check if role exists
      const role = await db
        .select()
        .from(roles)
        .where(eq(roles.id, roleId))
        .limit(1)
        .then(rows => rows[0]);
      
      if (!role) {
        return false;
      }
      
      // Check if user already has this role
      const existingRole = await db
        .select()
        .from(userRoles)
        .where(and(
          eq(userRoles.userId, userId),
          eq(userRoles.roleId, roleId)
        ))
        .limit(1);
      
      if (existingRole.length > 0) {
        return true; // User already has this role
      }
      
      // Assign role
      await db
        .insert(userRoles)
        .values({
          userId,
          roleId,
        });
      
      // Clear permission cache
      clearUserPermissionCache(userId);
      
      return true;
    } catch (error) {
      logger.error('Error assigning role to user', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        roleId
      });
      return false;
    }
  }

  /**
   * Remove role from user
   */
  async removeRoleFromUser(userId: string, roleId: string): Promise<boolean> {
    try {
      // Delete user role
      await db
        .delete(userRoles)
        .where(and(
          eq(userRoles.userId, userId),
          eq(userRoles.roleId, roleId)
        ));
      
      // Clear permission cache
      clearUserPermissionCache(userId);
      
      return true;
    } catch (error) {
      logger.error('Error removing role from user', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        roleId
      });
      return false;
    }
  }

  /**
   * Get user roles
   */
  async getUserRoles(userId: string): Promise<string[]> {
    try {
      // Check cache first
      const cachedRoles = await getCachedRoles(userId);
      if (cachedRoles) {
        return cachedRoles;
      }

      // Get user roles from database
      const roleEntries = await db
        .select({
          role: roles,
        })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .where(eq(userRoles.userId, userId));

      const userRoleNames = roleEntries.map(entry => entry.role.name);
      
      // Cache the roles
      await cacheUserRoles(userId, userRoleNames);
      
      return userRoleNames;
    } catch (error) {
      logger.error('Error getting user roles:', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId
      });
      return [];
    }
  }

  /**
   * Get users by role
   */
  async getUsersByRole(roleId: string, tenantId?: string) {
    try {
      let query = db
        .select({
          user: users,
        })
        .from(userRoles)
        .innerJoin(users, eq(userRoles.userId, users.id))
        .where(eq(userRoles.roleId, roleId));
      
      if (tenantId !== undefined) {
        query = query.where(eq(users.tenantId, tenantId));
      }
      
      const result = await query;
      
      return result.map(entry => entry.user);
    } catch (error) {
      logger.error('Error getting users by role', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        roleId,
        tenantId
      });
      return [];
    }
  }

  /**
   * Get user permissions
   */
  async getUserPermissions(userId: string): Promise<{ id: string; name: string }[]> {
    try {
      // Get direct user permissions
      const directPermissions = await db
        .select({
          id: permissions.id,
          name: permissions.name,
        })
        .from(userPermissions)
        .innerJoin(permissions, eq(userPermissions.permissionId, permissions.id))
        .where(eq(userPermissions.userId, userId));
      
      // Get role-based permissions
      const rolePermissions = await db
        .select({
          id: permissions.id,
          name: permissions.name,
        })
        .from(userRoles)
        .innerJoin(rolePermissions, eq(userRoles.roleId, rolePermissions.roleId))
        .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
        .where(eq(userRoles.userId, userId));
      
      // Combine and deduplicate permissions
      const allPermissions = [...directPermissions, ...rolePermissions];
      const uniquePermissions = allPermissions.filter(
        (permission, index, self) =>
          index === self.findIndex((p) => p.id === permission.id)
      );
      
      return uniquePermissions;
    } catch (error) {
      logger.error('Error getting user permissions', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      return [];
    }
  }

  /**
   * Update user profile
   */
  async updateUserProfile(
    userId: string,
    data: {
      name?: string;
      email?: string;
      avatarUrl?: string;
      title?: string;
      bio?: string;
      phone?: string;
      location?: string;
      socialLinks?: Record<string, string>;
      skills?: string[];
    }
  ): Promise<User | null> {
    try {
      // Prepare update data
      const updateData: any = {};
      if (data.name !== undefined) updateData.name = data.name;
      if (data.email !== undefined) updateData.email = data.email;
      if (data.avatarUrl !== undefined) updateData.avatarUrl = data.avatarUrl;
      if (data.title !== undefined) updateData.title = data.title;
      if (data.bio !== undefined) updateData.bio = data.bio;
      if (data.phone !== undefined) updateData.phone = data.phone;
      if (data.location !== undefined) updateData.location = data.location;
      if (data.socialLinks !== undefined) updateData.socialLinks = data.socialLinks;
      if (data.skills !== undefined) updateData.skills = data.skills;
      
      // Update user
      const [updatedUser] = await db
        .update(users)
        .set({
          ...updateData,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId))
        .returning();
      
      if (!updatedUser) {
        return null;
      }
      
      // Get user tenants
      const userTenantsList = await db
        .select({ tenantId: userTenants.tenantId, isPrimary: userTenants.isPrimary })
        .from(userTenants)
        .where(eq(userTenants.userId, userId));
      
      const tenantIds = userTenantsList.map(ut => ut.tenantId);
      const primaryTenantId = userTenantsList.find(ut => ut.isPrimary)?.tenantId || null;
      
      // Get user roles
      const userRoleNames = await permissionService.getUserRoles(userId);
      
      // Get user permissions
      const userPermissions = await permissionService.getUserPermissions(userId);
      
      return {
        ...updatedUser,
        tenantIds,
        primaryTenantId,
        roles: userRoleNames,
        permissions: userPermissions,
      };
    } catch (error) {
      logger.error('Error updating user profile', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId
      });
      return null;
    }
  }
  
  /**
   * Update user tenant settings
   */
  async updateUserTenantSettings(
    userId: string,
    tenantId: string,
    data: {
      displayName?: string;
      description?: string;
      color?: string;
      icon?: string;
      order?: number;
    }
  ): Promise<boolean> {
    try {
      // Check if user belongs to tenant
      const belongsToTenant = await db
        .select()
        .from(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId)
          )
        )
        .limit(1);
      
      if (belongsToTenant.length === 0) {
        return false; // User doesn't belong to this tenant
      }
      
      // Prepare update data
      const updateData: any = {};
      if (data.displayName !== undefined) updateData.displayName = data.displayName;
      if (data.description !== undefined) updateData.description = data.description;
      if (data.color !== undefined) updateData.color = data.color;
      if (data.icon !== undefined) updateData.icon = data.icon;
      if (data.order !== undefined) updateData.order = data.order;
      
      // Update user tenant settings
      await db
        .update(userTenants)
        .set(updateData)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId)
          )
        );
      
      return true;
    } catch (error) {
      logger.error('Error updating user tenant settings', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return false;
    }
  }
  
  /**
   * Get user tenant settings
   */
  async getUserTenantSettings(userId: string, tenantId: string): Promise<any | null> {
    try {
      const result = await db
        .select()
        .from(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId)
          )
        )
        .limit(1);
      
      if (result.length === 0) {
        return null;
      }
      
      return result[0];
    } catch (error) {
      logger.error('Error getting user tenant settings', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return null;
    }
  }
  
  /**
   * Get user tenants with settings
   */
  async getUserTenantsWithSettings(userId: string): Promise<any[]> {
    try {
      // Get user tenants with settings
      const userTenantsList = await db
        .select({
          tenantId: userTenants.tenantId,
          isPrimary: userTenants.isPrimary,
          displayName: userTenants.displayName,
          description: userTenants.description,
          color: userTenants.color,
          icon: userTenants.icon,
          order: userTenants.order,
        })
        .from(userTenants)
        .where(eq(userTenants.userId, userId));
      
      // Get tenant details
      const tenantDetails = await Promise.all(
        userTenantsList.map(async (ut) => {
          const tenant = await db
            .select()
            .from(tenants)
            .where(eq(tenants.id, ut.tenantId))
            .limit(1);
          
          if (tenant.length === 0) {
            return null;
          }
          
          return {
            id: tenant[0].id,
            name: tenant[0].name,
            domain: tenant[0].domain,
            status: tenant[0].status,
            settings: tenant[0].settings,
            displayName: ut.displayName || tenant[0].name,
            description: ut.description || null,
            color: ut.color || null,
            icon: ut.icon || null,
            order: ut.order || 0,
            isPrimary: ut.isPrimary,
          };
        })
      );
      
      return tenantDetails.filter(Boolean) as any[];
    } catch (error) {
      logger.error('Error getting user tenants with settings', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId
      });
      return [];
    }
  }
} 