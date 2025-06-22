import { db } from '../db';
import { users, userRoles, roles, permissions, userPermissions, rolePermissions } from '../db/schema';
import { eq, and, ne, inArray, like, sql, desc, asc } from 'drizzle-orm';
import { hashPassword } from '../utils/auth';
import * as permissionService from './permission.service';
import type { User, NewUser } from '../db/schema';
import { hash, compare } from 'bcryptjs';
import { logger } from '../utils/observability';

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
export async function getUserByEmail(email: string): Promise<User | null> {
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
}): Promise<User | null> {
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
): Promise<User | null> {
  try {
    // Check if user exists
    const existingUser = await getUserById(userId);
    if (!existingUser) {
      throw new Error('User not found');
    }
    
    // Prepare update data
    const updateData: Partial<NewUser> = {};
    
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
    permissionService.clearUserPermissionCache(userId);
    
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
    console.error('Error getting users by role:', error);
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

// User with roles and permissions interface
export interface UserWithRolesAndPermissions extends User {
  roles: string[];
  permissions: string[];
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
        tenantId: users.tenantId,
        externalId: users.externalId,
        externalProvider: users.externalProvider,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt
      }).from(users);
      
      // Apply tenant filter if provided
      if (tenantId !== undefined) {
        query_builder = query_builder.where(eq(users.tenantId, tenantId));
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
      
      // Get total count for pagination
      const totalCountResult = await db.select({
        count: sql<number>`count(*)`
      }).from(users);
      
      const totalCount = totalCountResult[0]?.count || 0;
      
      // Get roles for each user
      const usersWithRoles = await Promise.all(
        usersList.map(async (user) => {
          const userRoleNames = await permissionService.getUserRoles(user.id);
          
          // Filter by roles if provided
          if (roleFilter.length > 0) {
            const hasRole = roleFilter.some(role => userRoleNames.includes(role));
            if (!hasRole) return null;
          }
          
          return {
            ...user,
            roles: userRoleNames,
          };
        })
      );
      
      // Filter out null values (users that don't match role filter)
      const filteredUsers = usersWithRoles.filter(user => user !== null);
      
      return {
        users: filteredUsers,
        pagination: {
          total: totalCount,
          page,
          limit,
          pages: Math.ceil(totalCount / limit)
        }
      };
    } catch (error) {
      logger.error('Error getting all users', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      throw error;
    }
  }

  /**
   * Get user by ID
   */
  async getUserById(id: number): Promise<UserWithRolesAndPermissions | null> {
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
   * Get user by email
   */
  async getUserByEmail(email: string, tenantId?: number): Promise<User | null> {
    try {
      let query = db
        .select()
        .from(users)
        .where(eq(users.email, email));
      
      if (tenantId !== undefined) {
        query = query.where(eq(users.tenantId, tenantId));
      }
      
      return await query.limit(1).then(rows => rows[0] || null);
    } catch (error) {
      logger.error('Error getting user by email', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        email
      });
      throw error;
    }
  }

  /**
   * Create a new user
   */
  async createUser(data: Omit<NewUser, 'createdAt' | 'updatedAt'> & { roles?: string[] }): Promise<User> {
    try {
      // Create user
      const [newUser] = await db
        .insert(users)
        .values({
          name: data.name,
          email: data.email,
          password: data.password ? await hashPassword(data.password) : null,
          tenantId: data.tenantId,
          externalId: data.externalId,
          externalProvider: data.externalProvider,
        })
        .returning();
      
      if (!newUser) {
        throw new Error('Failed to create user');
      }
      
      // Assign roles if provided
      if (data.roles && data.roles.length > 0) {
        await permissionService.syncRoles(newUser.id, data.roles);
      } else {
        // Assign default user role
        await permissionService.assignRoleToUser(newUser.id, 'user');
      }
      
      return newUser;
    } catch (error) {
      logger.error('Error creating user', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        email: data.email
      });
      throw error;
    }
  }

  /**
   * Create multiple users in bulk
   */
  async bulkCreateUsers(users: Array<Omit<NewUser, 'createdAt' | 'updatedAt'> & { roles?: string[] }>): Promise<{ success: User[], failed: Array<{ email: string, reason: string }> }> {
    const results = {
      success: [] as User[],
      failed: [] as Array<{ email: string, reason: string }>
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
  async updateUser(id: number, data: Partial<Omit<NewUser, 'createdAt' | 'updatedAt'>> & { roles?: string[] }): Promise<User | null> {
    try {
      // Check if user exists
      const existingUser = await this.getUserById(id);
      if (!existingUser) {
        return null;
      }
      
      // Prepare update data
      const updateData: Partial<NewUser> = {};
      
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
  async bulkUpdateUsers(updates: Array<{ id: number, data: Partial<Omit<NewUser, 'createdAt' | 'updatedAt'>> & { roles?: string[] } }>): Promise<{ success: User[], failed: Array<{ id: number, reason: string }> }> {
    const results = {
      success: [] as User[],
      failed: [] as Array<{ id: number, reason: string }>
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
      permissionService.clearUserPermissionCache(id);
      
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
  async bulkDeleteUsers(ids: number[]): Promise<{ success: number[], failed: Array<{ id: number, reason: string }> }> {
    const results = {
      success: [] as number[],
      failed: [] as Array<{ id: number, reason: string }>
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
  async verifyCredentials(email: string, password: string, tenantId?: number): Promise<User | null> {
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
      permissionService.clearUserPermissionCache(userId);
      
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
      permissionService.clearUserPermissionCache(userId);
      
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
} 