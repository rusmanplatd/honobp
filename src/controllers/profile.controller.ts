import { UserService } from '../services/user.service';
import { PermissionService } from '../services/permission.service';
import { z } from 'zod';
import { HTTPException } from 'hono/http-exception';
import type { Context } from 'hono';
import { logger } from '../utils/observability';

const userService = new UserService();
const permissionService = new PermissionService();

// Validation schemas
export const updateProfileSchema = z.object({
  name: z.string().min(3).max(255).optional(),
  email: z.string().email().optional(),
  currentPassword: z.string().min(6).optional(),
  newPassword: z.string().min(6).optional(),
});

// OpenAPI schemas
export const userProfileSchema = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string().email(),
  tenantId: z.number().nullable(),
  externalId: z.string().nullable(),
  externalProvider: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const userProfileResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    user: userProfileSchema,
    roles: z.array(z.object({
      id: z.number(),
      name: z.string(),
      description: z.string().nullable(),
    })),
    permissions: z.array(z.string()),
  }),
});

export const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Define schemas
export const profileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  email: z.string().email().optional(),
  avatarUrl: z.string().url().optional(),
  title: z.string().max(100).optional(),
  bio: z.string().max(1000).optional(),
  phone: z.string().max(20).optional(),
  location: z.string().max(100).optional(),
  socialLinks: z.record(z.string().url()).optional(),
  skills: z.array(z.string()).optional(),
});

export const profileResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    id: z.number(),
    name: z.string(),
    email: z.string().email(),
    avatarUrl: z.string().nullable().optional(),
    title: z.string().nullable().optional(),
    bio: z.string().nullable().optional(),
    phone: z.string().nullable().optional(),
    location: z.string().nullable().optional(),
    socialLinks: z.record(z.string()).optional(),
    skills: z.array(z.string()).optional(),
  }),
});

// Controller functions
export async function getUserProfile(c: Context) {
  try {
    const user = c.get('user');
    const tenantId = c.get('tenantId');
    
    // Get user details
    const userDetails = await userService.getUserById(user.id);
    
    if (!userDetails) {
      throw new HTTPException(404, { message: 'User not found' });
    }
    
    // Get user roles
    const roles = await userService.getUserRoles(user.id);
    
    // Get user permissions
    const permissionObjects = await permissionService.getAllPermissionsForUser(user.id, tenantId);
    const permissions = permissionObjects.map(p => p.name);
    
    return c.json({
      success: true,
      data: {
        user: userDetails,
        roles,
        permissions,
      },
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    throw new HTTPException(500, { message: 'Failed to retrieve user profile' });
  }
}

export async function updateUserProfile(c: Context) {
  try {
    const user = c.get('user');
    const tenantId = c.get('tenantId');
    const { name, email, currentPassword, newPassword } = await c.req.json();
    
    // Update user profile
    const updatedUser = await userService.updateUser(user.id, {
      name,
      email,
      currentPassword,
      newPassword,
      tenantId,
    });
    
    // Get updated roles
    const roles = await userService.getUserRoles(user.id);
    
    // Get updated permissions
    const permissionObjects = await permissionService.getAllPermissionsForUser(user.id, tenantId);
    const permissions = permissionObjects.map(p => p.name);
    
    return c.json({
      success: true,
      data: {
        user: updatedUser,
        roles,
        permissions,
      },
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    throw new HTTPException(500, { message: 'Failed to update user profile' });
  }
}

/**
 * Get current user's profile
 */
export async function getProfile(c: Context) {
  try {
    const user = c.get('user');
    
    if (!user) {
      throw new HTTPException(401, { message: 'Unauthorized' });
    }
    
    const profile = await userService.getUserById(user.id);
    
    if (!profile) {
      throw new HTTPException(404, { message: 'Profile not found' });
    }
    
    // Remove sensitive information
    const { password, ...userProfile } = profile;
    
    return c.json({
      success: true,
      data: userProfile
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    logger.error('Error fetching user profile', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to fetch profile' });
  }
}

/**
 * Update current user's profile
 */
export async function updateProfile(c: Context) {
  try {
    const user = c.get('user');
    
    if (!user) {
      throw new HTTPException(401, { message: 'Unauthorized' });
    }
    
    const data = await c.req.json();
    
    // Validate input data
    const validationResult = profileSchema.safeParse(data);
    
    if (!validationResult.success) {
      return c.json({
        success: false,
        message: 'Invalid input data',
        errors: validationResult.error.errors.map(e => e.message)
      }, 400);
    }
    
    // Check if email is being changed and if it's already in use
    if (data.email && data.email !== user.email) {
      const existingUser = await userService.getUserByEmail(data.email);
      
      if (existingUser && existingUser.id !== user.id) {
        return c.json({
          success: false,
          message: 'Email is already in use'
        }, 409);
      }
    }
    
    // Update profile
    const updatedProfile = await userService.updateUserProfile(user.id, data);
    
    if (!updatedProfile) {
      throw new HTTPException(404, { message: 'Profile not found' });
    }
    
    // Remove sensitive information
    const { password, ...userProfile } = updatedProfile;
    
    return c.json({
      success: true,
      data: userProfile
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    logger.error('Error updating user profile', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to update profile' });
  }
}

/**
 * Change profile picture
 */
export async function changeProfilePicture(c: Context) {
  try {
    const user = c.get('user');
    
    if (!user) {
      throw new HTTPException(401, { message: 'Unauthorized' });
    }
    
    const { avatarUrl } = await c.req.json();
    
    if (!avatarUrl) {
      return c.json({
        success: false,
        message: 'Avatar URL is required'
      }, 400);
    }
    
    // Update profile picture
    const updatedProfile = await userService.updateUserProfile(user.id, { avatarUrl });
    
    if (!updatedProfile) {
      throw new HTTPException(404, { message: 'Profile not found' });
    }
    
    return c.json({
      success: true,
      message: 'Profile picture updated successfully',
      data: {
        avatarUrl: updatedProfile.avatarUrl
      }
    });
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }
    
    logger.error('Error changing profile picture', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to change profile picture' });
  }
}
