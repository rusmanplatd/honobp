import { UserService } from "../services/user.service";
import { PermissionService } from "../services/permission.service";
import type { Context } from "hono";
import { logger } from "../utils/observability";
import {
  updateProfileSchema,
  userProfileSchema,
  userProfileResponseSchema,
  errorResponseSchema,
  profileSchema,
  profileResponseSchema,
  changeAvatarSchema,
} from "../schemas/profile.schema";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
  badRequestResponse,
  unauthorizedResponse,
  handleControllerError,
} from "../utils/responseUtils";
import { validateRequestAndThrow } from "../utils/validator";

const userService = new UserService();
const permissionService = new PermissionService();

// Controller functions
export async function getUserProfile(c: Context) {
  try {
    const user = c.get("user");
    const tenantId = c.get("tenantId");

    // Get user details
    const userDetails = await userService.getUserById(user.id);

    if (!userDetails) {
      return notFoundResponse(c, "User not found");
    }

    // Get user roles
    const roles = await userService.getUserRoles(user.id);

    // Get user permissions
    const permissionObjects = await permissionService.getAllPermissionsForUser(
      user.id,
      tenantId,
    );
    const permissions = permissionObjects.map((p) => p.name);

    return successResponse(c, {
      user: userDetails,
      roles,
      permissions,
    });
  } catch (error) {
    return handleControllerError(c, error, "user profile");
  }
}

export async function updateUserProfile(c: Context) {
  try {
    const user = c.get("user");
    const tenantId = c.get("tenantId");

    // Validate request data
    const data = await validateRequestAndThrow(c, updateProfileSchema);

    // Update user profile
    const updatedUser = await userService.updateUser(user.id, {
      ...data,
      tenantId,
    });

    if (!updatedUser) {
      return notFoundResponse(c, "User not found");
    }

    // Get updated roles
    const roles = await userService.getUserRoles(user.id);

    // Get updated permissions
    const permissionObjects = await permissionService.getAllPermissionsForUser(
      user.id,
      tenantId,
    );
    const permissions = permissionObjects.map((p) => p.name);

    return successResponse(c, {
      user: updatedUser,
      roles,
      permissions,
    });
  } catch (error) {
    return handleControllerError(c, error, "user profile update");
  }
}

/**
 * Get current user's profile
 */
export async function getProfile(c: Context) {
  try {
    const user = c.get("user");

    if (!user) {
      return unauthorizedResponse(c);
    }

    const profile = await userService.getUserById(user.id);

    if (!profile) {
      return notFoundResponse(c, "Profile not found");
    }

    // Remove sensitive information
    const { password, ...userProfile } = profile;

    return successResponse(c, userProfile);
  } catch (error) {
    return handleControllerError(c, error, "user profile");
  }
}

/**
 * Update current user's profile
 */
export async function updateProfile(c: Context) {
  try {
    const user = c.get("user");

    if (!user) {
      return unauthorizedResponse(c);
    }

    // Validate request data
    const data = await validateRequestAndThrow(c, profileSchema);

    // Check if email is being changed and if it's already in use
    if (data.email && data.email !== user.email) {
      const existingUser = await userService.getUserByEmail(data.email);

      if (existingUser && existingUser.id !== user.id) {
        return errorResponse(c, "Email is already in use", 409);
      }
    }

    // Update profile
    const updatedProfile = await userService.updateUserProfile(user.id, data);

    if (!updatedProfile) {
      return notFoundResponse(c, "Profile not found");
    }

    // Remove sensitive information
    const { password, ...userProfile } = updatedProfile;

    return successResponse(c, userProfile);
  } catch (error) {
    return handleControllerError(c, error, "profile update");
  }
}

/**
 * Change profile picture
 */
export async function changeProfilePicture(c: Context) {
  try {
    const user = c.get("user");

    if (!user) {
      return unauthorizedResponse(c);
    }

    const { avatarUrl } = await validateRequestAndThrow(c, changeAvatarSchema);

    // Update profile picture
    const updatedProfile = await userService.updateUserProfile(user.id, {
      avatarUrl,
    });

    if (!updatedProfile) {
      return notFoundResponse(c, "Profile not found");
    }

    return successResponse(c, {
      message: "Profile picture updated successfully",
      avatarUrl: updatedProfile.avatarUrl,
    });
  } catch (error) {
    return handleControllerError(c, error, "profile picture update");
  }
}
