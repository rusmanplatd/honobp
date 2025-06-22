import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import * as userServiceModule from '../services/user.service';
import * as permissionService from '../services/permission.service';
import { validateRequest } from '../utils/validator';
import { logger } from '../utils/observability';

const userServiceInstance = new userServiceModule.UserService();

// Define common schemas for OpenAPI documentation
export const userSchema = z.object({
  id: z.number(),
  email: z.string().email(),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
  roles: z.array(z.object({
    id: z.number(),
    name: z.string()
  })).optional()
});

export const userResponseSchema = z.object({
  success: z.boolean(),
  data: userSchema
});

export const usersResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(userSchema)
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string()
});

// Schema for user ID parameter
export const userIdParamSchema = z.object({
  id: z.string().transform(val => parseInt(val, 10))
});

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
    const tenantId = c.get('tenantId');

    // Get users with options
    const result = await userServiceModule.getAllUsers({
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
    const userId = Number(c.req.param('id'));
    if (isNaN(userId)) {
      throw new HTTPException(400, { message: 'Invalid user ID' });
    }

    const user = await userServiceModule.getUserById(userId);
    if (!user) {
      throw new HTTPException(404, { message: 'User not found' });
    }

    // Remove password from response
    const { password, ...userWithoutPassword } = user;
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

// Create user schema
export const createUserSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(100),
  roles: z.array(z.string()).optional(),
  tenantId: z.number().optional(),
  externalId: z.string().optional(),
  externalProvider: z.string().optional(),
});

// Create a new user
export async function createUser(c: Context) {
  const { success, data, error } = await validateRequest(c, createUserSchema);
  if (!success || !data) {
    return c.json({ error });
  }

  try {
    // Check if email is already in use
    const existingUser = await userServiceModule.getUserByEmail(data.email, data.tenantId);
    if (existingUser) {
      throw new HTTPException(409, { message: 'Email already in use' });
    }

    const newUser = await userServiceModule.createUser(data);
    
    // Remove password from response
    const { password, ...userWithoutPassword } = newUser;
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

// Bulk create users schema
export const bulkCreateUsersSchema = z.object({
  users: z.array(z.object({
    name: z.string().min(2).max(100),
    email: z.string().email(),
    password: z.string().min(8).max(100).optional(),
    roles: z.array(z.string()).optional(),
    tenantId: z.number().optional(),
    externalId: z.string().optional(),
    externalProvider: z.string().optional(),
  }))
});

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
        const { password, ...userWithoutPassword } = user;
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

// Update user schema
export const updateUserSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  email: z.string().email().optional(),
  password: z.string().min(8).max(100).optional(),
  roles: z.array(z.string()).optional(),
  tenantId: z.number().optional(),
  externalId: z.string().optional(),
  externalProvider: z.string().optional(),
});

// Update a user
export async function updateUser(c: Context) {
  const userId = Number(c.req.param('id'));
  if (isNaN(userId)) {
    throw new HTTPException(400, { message: 'Invalid user ID' });
  }

  const { success, data, error } = await validateRequest(c, updateUserSchema);
  if (!success || !data) {
    return c.json({ error });
  }

  try {
    const updatedUser = await userServiceInstance.updateUser(userId, data);
    if (!updatedUser) {
      throw new HTTPException(404, { message: 'User not found' });
    }

    // Remove password from response
    const { password, ...userWithoutPassword } = updatedUser;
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

// Bulk update users schema
const bulkUpdateUsersSchema = z.object({
  users: z.array(z.object({
    id: z.number(),
    data: z.object({
      name: z.string().min(2).max(100).optional(),
      email: z.string().email().optional(),
      password: z.string().min(8).max(100).optional(),
      roles: z.array(z.string()).optional(),
      tenantId: z.number().optional(),
      externalId: z.string().optional(),
      externalProvider: z.string().optional(),
    })
  }))
});

// Bulk update users
export async function bulkUpdateUsers(c: Context) {
  const { success, data, error } = await validateRequest(c, bulkUpdateUsersSchema);
  if (!success || !data) {
    return c.json({ error }, 400);
  }

  try {
    const result = await userServiceInstance.bulkUpdateUsers(data.users);
    
    // Remove passwords from successful users
    const sanitizedResult = {
      success: result.success.map(user => {
        const { password, ...userWithoutPassword } = user;
        return userWithoutPassword;
      }),
      failed: result.failed
    };
    
    return c.json(sanitizedResult);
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
  const userId = Number(c.req.param('id'));
  if (isNaN(userId)) {
    throw new HTTPException(400, { message: 'Invalid user ID' });
  }

  try {
    const success = await userServiceInstance.deleteUser(userId);
    if (!success) {
      throw new HTTPException(404, { message: 'User not found' });
    }

    return c.json({ message: 'User deleted successfully' });
  } catch (error: any) {
    if (error.message === 'User not found') {
      throw new HTTPException(404, { message: 'User not found' });
    }
    logger.error('Error deleting user:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to delete user' });
  }
}

// Bulk delete users schema
const bulkDeleteUsersSchema = z.object({
  userIds: z.array(z.number())
});

// Bulk delete users
export async function bulkDeleteUsers(c: Context) {
  const { success, data, error } = await validateRequest(c, bulkDeleteUsersSchema);
  if (!success || !data) {
    return c.json({ error }, 400);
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
    const user = c.get('user');
    
    // Get user with roles and permissions
    const userWithRolesAndPermissions = await userServiceModule.getUserById(user.id);
    if (!userWithRolesAndPermissions) {
      throw new HTTPException(404, { message: 'User not found' });
    }
    
    // Remove password from response
    const { password, ...userWithoutPassword } = userWithRolesAndPermissions;
    
    return c.json(userWithoutPassword);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error fetching current user:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to fetch current user' });
  }
}

// Assign roles schema
const assignRolesSchema = z.object({
  roles: z.array(z.string()).min(1),
});

// Assign roles to a user
export async function assignRolesToUser(c: Context) {
  const userId = Number(c.req.param('id'));
  if (isNaN(userId)) {
    throw new HTTPException(400, { message: 'Invalid user ID' });
  }

  const { success, data, error } = await validateRequest(c, assignRolesSchema);
  if (!success || !data) {
    return c.json({ error }, 400);
  }

  try {
    // Check if user exists
    const user = await userServiceModule.getUserById(userId);
    if (!user) {
      throw new HTTPException(404, { message: 'User not found' });
    }

    // Assign roles
    const result = await userServiceModule.assignRolesToUser(userId, data.roles);
    if (!result) {
      throw new HTTPException(500, { message: 'Failed to assign roles' });
    }

    return c.json({ message: 'Roles assigned successfully' });
  } catch (error: any) {
    if (error instanceof HTTPException) {
      throw error;
    }
    logger.error('Error assigning roles:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to assign roles' });
  }
}

// Check user permissions
export async function checkUserPermissions(c: Context) {
  const userId = Number(c.req.param('id'));
  if (isNaN(userId)) {
    throw new HTTPException(400, { message: 'Invalid user ID' });
  }

  const permissionName = c.req.query('permission');
  if (!permissionName) {
    throw new HTTPException(400, { message: 'Permission name is required' });
  }

  try {
    // Check if user exists
    const user = await userServiceModule.getUserById(userId);
    if (!user) {
      throw new HTTPException(404, { message: 'User not found' });
    }

    // Check permission
    const hasPermission = await permissionService.hasPermission(userId, permissionName);

    return c.json({ 
      userId, 
      permission: permissionName, 
      hasPermission 
    });
  } catch (error) {
    logger.error('Error checking user permissions:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to check user permissions' });
  }
}

// Get users by role
export async function getUsersByRole(c: Context) {
  const roleName = c.req.query('role');
  if (!roleName) {
    throw new HTTPException(400, { message: 'Role name is required' });
  }

  try {
    const users = await userServiceModule.getUsersByRole(roleName);
    
    // Remove passwords from response
    const usersWithoutPasswords = users.map(user => {
      const { password, ...userWithoutPassword } = user;
      return userWithoutPassword;
    });
    
    return c.json({ users: usersWithoutPasswords });
  } catch (error) {
    logger.error('Error getting users by role:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw new HTTPException(500, { message: 'Failed to get users by role' });
  }
}