import { db } from '../db';
import { users, roles, permissions, userRoles, rolePermissions, userPermissions, mfaSettings, userTenants, tenants } from '../db/schema';
import { eq, and, or, like, ilike, sql, desc, asc, inArray, isNull, ne } from 'drizzle-orm';
import { hash, compare } from 'bcryptjs';
import * as permissionService from './permission.service';
import { clearUserPermissionCache } from '../utils/permissionCache';
import { logger } from '../utils/observability';
import { getUserPrimaryTenant } from '../utils/tenantUtils';
import { hashPassword } from '../utils/auth';

/**
 * Get all users with their roles
 */
export async function getAllUsers(): Promise<any[]> {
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
    console.error('Error getting all users:', error);
    throw error;
  }
}

/**
 * Get user by ID with roles
 */
export async function getUserById(userId: number): Promise<any | null> {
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
    console.error('Error getting user by ID:', error);
    throw error;
  }
}

/**
 * Get user by email
 */
export async function getUserByEmail(email: string): Promise<any | null> {
  try {
    return await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1)
      .then(rows => rows[0] || null);
  } catch (error) {
    console.error('Error getting user by email:', error);
    throw error;
  }
}

/**
 * Create a new user
 */
export async function createUser(userData: { 
  name: string; 
  email: string; 
  password: string; 
  roles?: string[] 
}): Promise<any | null> {
  try {
    // Check if email is already taken
    const existingUser = await getUserByEmail(userData.email);
    if (existingUser) {
      throw new Error('Email already in use');
    }
    
    // Hash password
    const hashedPassword = await hashPassword(userData.password);
    
    // Create user
    const newUser = await db
      .insert(users)
      .values({
        name: userData.name,
        email: userData.email,
        password: hashedPassword,
      })
      .returning()
      .then(rows => rows[0]);
    
    if (!newUser) {
      throw new Error('Failed to create user');
    }
    
    // Assign roles if provided
    if (userData.roles && userData.roles.length > 0) {
      await permissionService.syncRoles(newUser.id, userData.roles);
    } else {
      // Assign default user role
      await permissionService.assignRoleToUser(newUser.id, 'user');
    }
    
    return newUser;
  } catch (error) {
    console.error('Error creating user:', error);
    throw error;
  }
}

/**
 * Update a user
 */
export async function updateUser(
  userId: number, 
  userData: { 
    name?: string; 
    email?: string; 
    password?: string; 
    roles?: string[] 
  }
): Promise<any | null> {
  try {
    // Check if user exists
    const existingUser = await getUserById(userId);
    if (!existingUser) {
      throw new Error('User not found');
    }
    
    // Prepare update data
    const updateData: Partial<any> = {};
    
    if (userData.name) {
      updateData.name = userData.name;
    }
    
    if (userData.email) {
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
    
    if (userData.password) {
      updateData.password = await hashPassword(userData.password);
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
    if (userData.roles) {
      await permissionService.syncRoles(userId, userData.roles);
    }
    
    return updatedUser;
  } catch (error) {
    console.error('Update user error:', error);
    throw error;
  }
}

/**
 * Delete a user
 */
export async function deleteUser(userId: number): Promise<boolean> {
  try {
    // Check if user exists
    const existingUser = await getUserById(userId);
    if (!existingUser) {
      throw new Error('User not found');
    }
    
    // Delete user (cascade will handle related records)
    await db
      .delete(users)
      .where(eq(users.id, userId));
    
    // Clear permission cache
    clearUserPermissionCache(userId);
    
    return true;
  } catch (error) {
    console.error('Delete user error:', error);
    throw error;
  }
}

/**
 * Check if a user has direct permission (not through roles)
 */
export async function hasDirectPermission(userId: number, permissionName: string): Promise<boolean> {
  return permissionService.hasPermission(userId, permissionName);
}

/**
 * Assign multiple roles to a user
 */
export async function assignRolesToUser(userId: number, roleNames: string[]): Promise<boolean> {
  return permissionService.syncRoles(userId, roleNames);
}

/**
 * Get users with a specific role
 */
export async function getUsersByRole(roleName: string): Promise<any[]> {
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
    console.error('Error getting users by role:', error);
    throw error;
  }
}

/**
 * Get users with a specific permission
 */
export async function getUsersByPermission(permissionName: string): Promise<any[]> {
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
    
    return usersWithPermission.filter(Boolean) as any[];
  } catch (error) {
    console.error('Error getting users by permission:', error);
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
  tenantId?: number;
}

// User interface for service operations
export interface UserData {
  id: number;
  name: string;
  email: string;
  tenantIds?: number[];
  primaryTenantId?: number | null;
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
      const {
        query = '',
        page = 1,
        limit = 20,
        sortBy = 'createdAt',
        sortOrder = 'desc',
        roles: roleFilter = [],
        tenantId
      } = options;
      
      const offset = (page - 1) * limit;
      
      // Start building query
      let query_builder = db.select({
        id: users.id,
        name: users.name,
        email: users.email,
        externalId: users.externalId,
        externalProvider: users.externalProvider,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt
      }).from(users);
      
      // Apply tenant filter if provided
      if (tenantId !== undefined) {
        query_builder = query_builder
          .innerJoin(userTenants, eq(users.id, userTenants.userId))
          .where(eq(userTenants.tenantId, tenantId));
      }
      
      // Apply search filter if provided
      if (query) {
        query_builder = query_builder.where(
          sql`${users.name} ILIKE ${'%' + query + '%'} OR ${users.email} ILIKE ${'%' + query + '%'}`
        );
      }
      
      // Apply sorting
      if (sortBy === 'name') {
        query_builder = query_builder.orderBy(sortOrder === 'asc' ? asc(users.name) : desc(users.name));
      } else if (sortBy === 'email') {
        query_builder = query_builder.orderBy(sortOrder === 'asc' ? asc(users.email) : desc(users.email));
      } else if (sortBy === 'createdAt') {
        query_builder = query_builder.orderBy(sortOrder === 'asc' ? asc(users.createdAt) : desc(users.createdAt));
      } else {
        query_builder = query_builder.orderBy(desc(users.createdAt));
      }
      
      // Apply pagination
      query_builder = query_builder.limit(limit).offset(offset);
      
      // Execute query
      const usersList = await query_builder;
      
      // If tenant filter is applied, get the total count with the filter
      let totalCount = 0;
      
      if (tenantId !== undefined) {
        const countResult = await db
          .select({ count: sql<number>`count(*)` })
          .from(users)
          .innerJoin(userTenants, eq(users.id, userTenants.userId))
          .where(eq(userTenants.tenantId, tenantId));
        
        totalCount = countResult[0]?.count || 0;
      } else {
        const countResult = await db
          .select({ count: sql<number>`count(*)` })
          .from(users);
        
        totalCount = countResult[0]?.count || 0;
      }
      
      // Enrich user data with tenant information
      const enrichedUsers = await Promise.all(usersList.map(async (user) => {
        // Get user tenants
        const userTenantsList = await db
          .select({ tenantId: userTenants.tenantId, isPrimary: userTenants.isPrimary })
          .from(userTenants)
          .where(eq(userTenants.userId, user.id));
        
        const tenantIds = userTenantsList.map(ut => ut.tenantId);
        const primaryTenantId = userTenantsList.find(ut => ut.isPrimary)?.tenantId || null;
        
        return {
          ...user,
          tenantIds,
          primaryTenantId
        };
      }));
      
      return {
        data: enrichedUsers,
        pagination: {
          page,
          limit,
          totalCount,
          totalPages: Math.ceil(totalCount / limit)
        }
      };
    } catch (error) {
      logger.error('Error getting all users', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        options
      });
      
      return {
        data: [],
        pagination: {
          page: options.page || 1,
          limit: options.limit || 20,
          totalCount: 0,
          totalPages: 0
        }
      };
    }
  }

  /**
   * Get user by ID
   */
  async getUserById(id: number): Promise<any | null> {
    try {
      // Get user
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
      const userRoleNames = await permissionService.getUserRoles(id);
      
      // Get user permissions
      const userPermissions = await permissionService.getUserPermissions(id);
      
      return {
        ...user,
        roles: userRoleNames,
        permissions: userPermissions,
      };
    } catch (error) {
      logger.error('Error getting user by ID', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId: id
      });
      throw error;
    }
  }

  /**
   * Get user by email, optionally filtered by tenant
   */
  async getUserByEmail(email: string, tenantId?: number): Promise<any | null> {
    try {
      const result = await db.select().from(users).where(eq(users.email, email));
      
      if (result.length === 0) {
        return null;
      }
      
      const user = result[0];
      
      // Get user tenants
      const userTenantsList = await db
        .select({ tenantId: userTenants.tenantId, isPrimary: userTenants.isPrimary })
        .from(userTenants)
        .where(eq(userTenants.userId, user.id));
      
      const tenantIds = userTenantsList.map(ut => ut.tenantId);
      const primaryTenantId = userTenantsList.find(ut => ut.isPrimary)?.tenantId || null;
      
      // If tenantId is specified, check if user belongs to that tenant
      if (tenantId !== undefined && !tenantIds.includes(tenantId)) {
        return null;
      }
      
      // Get user roles
      const userRoleNames = await permissionService.getUserRoles(user.id);
      
      // Get user permissions
      const userPermissions = await permissionService.getUserPermissions(user.id);
      
      return {
        ...user,
        tenantIds,
        primaryTenantId,
        roles: userRoleNames,
        permissions: userPermissions,
      };
    } catch (error) {
      logger.error('Error getting user by email', {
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
    tenantId?: number;
    externalId?: string;
    externalProvider?: string;
    emailVerified?: boolean;
    passwordChangedAt?: Date;
  }): Promise<any | null> {
    try {
      // Hash password if provided
      let hashedPassword: string | undefined = undefined;
      
      if (data.password) {
        hashedPassword = await hash(data.password, 10);
      }
      
      // Create user
      const [user] = await db.insert(users).values({
        name: data.name,
        email: data.email,
        password: hashedPassword,
        externalId: data.externalId,
        externalProvider: data.externalProvider,
        emailVerified: data.emailVerified || false,
        passwordChangedAt: data.passwordChangedAt,
      }).returning();
      
      if (!user) {
        return null;
      }
      
      // If tenantId is provided, associate user with tenant
      if (data.tenantId) {
        await db.insert(userTenants).values({
          userId: user.id,
          tenantId: data.tenantId,
          isPrimary: true, // First tenant is primary by default
        });
      }
      
      // Get user roles
      const userRoleNames = await permissionService.getUserRoles(user.id);
      
      // Get user permissions
      const userPermissions = await permissionService.getUserPermissions(user.id);
      
      // Return user with tenant information
      return {
        ...user,
        tenantIds: data.tenantId ? [data.tenantId] : [],
        primaryTenantId: data.tenantId || null,
        roles: userRoleNames,
        permissions: userPermissions,
      };
    } catch (error) {
      logger.error('Error creating user', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        email: data.email
      });
      return null;
    }
  }

  /**
   * Add a user to a tenant
   */
  async addUserToTenant(userId: number, tenantId: number, isPrimary: boolean = false): Promise<boolean> {
    try {
      // Check if user already belongs to tenant
      const existingRelation = await db
        .select()
        .from(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId)
          )
        )
        .limit(1);
      
      if (existingRelation.length > 0) {
        // If relation exists and we need to update isPrimary
        if (isPrimary && !existingRelation[0].isPrimary) {
          // First, set all existing relations to non-primary
          if (isPrimary) {
            await db
              .update(userTenants)
              .set({ isPrimary: false })
              .where(eq(userTenants.userId, userId));
          }
          
          // Then update this relation
          await db
            .update(userTenants)
            .set({ isPrimary })
            .where(
              and(
                eq(userTenants.userId, userId),
                eq(userTenants.tenantId, tenantId)
              )
            );
        }
        
        return true;
      }
      
      // If this is going to be the primary tenant, first set all existing to non-primary
      if (isPrimary) {
        await db
          .update(userTenants)
          .set({ isPrimary: false })
          .where(eq(userTenants.userId, userId));
      }
      
      // Create new relation
      await db.insert(userTenants).values({
        userId,
        tenantId,
        isPrimary
      });
      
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
   * Remove a user from a tenant
   */
  async removeUserFromTenant(userId: number, tenantId: number): Promise<boolean> {
    try {
      // Check if this is the user's primary tenant
      const relation = await db
        .select()
        .from(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId)
          )
        )
        .limit(1);
      
      if (relation.length === 0) {
        return true; // User is not part of this tenant, nothing to do
      }
      
      const isPrimary = relation[0].isPrimary;
      
      // Delete the relation
      await db
        .delete(userTenants)
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId)
          )
        );
      
      // If this was the primary tenant, set another tenant as primary if available
      if (isPrimary) {
        const remainingTenants = await db
          .select()
          .from(userTenants)
          .where(eq(userTenants.userId, userId))
          .limit(1);
        
        if (remainingTenants.length > 0) {
          await db
            .update(userTenants)
            .set({ isPrimary: true })
            .where(
              and(
                eq(userTenants.userId, userId),
                eq(userTenants.tenantId, remainingTenants[0].tenantId)
              )
            );
        }
      }
      
      return true;
    } catch (error) {
      logger.error('Error removing user from tenant', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
        tenantId
      });
      return false;
    }
  }

  /**
   * Set user's primary tenant
   */
  async setUserPrimaryTenant(userId: number, tenantId: number): Promise<boolean> {
    try {
      // Check if user belongs to the tenant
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
      
      // Set all tenants to non-primary
      await db
        .update(userTenants)
        .set({ isPrimary: false })
        .where(eq(userTenants.userId, userId));
      
      // Set the specified tenant as primary
      await db
        .update(userTenants)
        .set({ isPrimary: true })
        .where(
          and(
            eq(userTenants.userId, userId),
            eq(userTenants.tenantId, tenantId)
          )
        );
      
      return true;
    } catch (error) {
      logger.error('Error setting user primary tenant', {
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
  async getUserTenants(userId: number): Promise<{ tenantId: number; isPrimary: boolean }[]> {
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
  async updateUser(id: number, data: Partial<Omit<any, 'createdAt' | 'updatedAt'>> & { roles?: string[] }): Promise<any | null> {
    try {
      // Check if user exists
      const existingUser = await this.getUserById(id);
      if (!existingUser) {
        return null;
      }
      
      // Prepare update data
      const updateData: Partial<any> = {};
      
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
      
      if (data.password) {
        updateData.password = await hashPassword(data.password);
      }
      
      if (data.tenantId !== undefined) {
        updateData.tenantId = data.tenantId;
      }
      
      if (data.externalId !== undefined) {
        updateData.externalId = data.externalId;
      }
      
      if (data.externalProvider !== undefined) {
        updateData.externalProvider = data.externalProvider;
      }
      
      // Update timestamp
      updateData.updatedAt = new Date();
      
      // Update user
      const [updatedUser] = await db
        .update(users)
        .set(updateData)
        .where(eq(users.id, id))
        .returning();
      
      if (!updatedUser) {
        return null;
      }
      
      // Update roles if provided
      if (data.roles) {
        await permissionService.syncRoles(id, data.roles);
      }
      
      return updatedUser;
    } catch (error) {
      logger.error('Error updating user', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId: id
      });
      throw error;
    }
  }

  /**
   * Bulk update users
   */
  async bulkUpdateUsers(updates: Array<{ id: number; data: Partial<Omit<any, 'createdAt' | 'updatedAt'>> & { roles?: string[] } }>): Promise<{ success: any[]; failed: Array<{ id: number; reason: string }> }> {
    const results = {
      success: [] as any[],
      failed: [] as Array<{ id: number; reason: string }>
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
  async deleteUser(id: number): Promise<boolean> {
    try {
      // Check if user exists
      const existingUser = await this.getUserById(id);
      if (!existingUser) {
        return false;
      }
      
      // Delete user (cascade will handle related records)
      await db
        .delete(users)
        .where(eq(users.id, id));
      
      // Clear permission cache
      clearUserPermissionCache(id);
      
      return true;
    } catch (error) {
      logger.error('Error deleting user', {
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
  async bulkDeleteUsers(ids: number[]): Promise<{ success: number[]; failed: Array<{ id: number; reason: string }> }> {
    const results = {
      success: [] as number[],
      failed: [] as Array<{ id: number; reason: string }>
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
  async verifyPassword(email: string, password: string, tenantId?: number): Promise<boolean> {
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
  async verifyCredentials(email: string, password: string, tenantId?: number): Promise<any | null> {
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
  async assignRoleToUser(userId: number, roleId: number): Promise<boolean> {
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
  async removeRoleFromUser(userId: number, roleId: number): Promise<boolean> {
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
  async getUserRoles(userId: number) {
    try {
      const userRoleEntries = await db
        .select({
          role: roles,
        })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .where(eq(userRoles.userId, userId));
      
      return userRoleEntries.map(entry => entry.role);
    } catch (error) {
      logger.error('Error getting user roles', {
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
  async getUsersByRole(roleId: number, tenantId?: number) {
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
  async getUserPermissions(userId: number): Promise<{ id: number; name: string }[]> {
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
    userId: number,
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
  ): Promise<any | null> {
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
    userId: number,
    tenantId: number,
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
  async getUserTenantSettings(userId: number, tenantId: number): Promise<any | null> {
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
  async getUserTenantsWithSettings(userId: number): Promise<any[]> {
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