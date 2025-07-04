import type { Context } from "hono";
import { z } from "zod";
import { zValidator } from "@hono/zod-validator";
import * as passwordService from "../services/password.service";
import * as userService from "../services/user.service";
import { env } from "../config/env";
import { logger } from "../utils/observability";
import { getClientIp } from "../utils/requestUtils";
import { authenticate } from "../middlewares/auth";
import {
  forgotPasswordSchema,
  requestResetSchema,
  resetPasswordSchema,
  verifyTokenSchema,
  changePasswordSchema,
  responseSchema,
  errorResponseSchema,
} from "../schemas/password.schema";
import { validateRequestAndThrow } from "../utils/validator";
import {
  successResponse,
  errorResponse,
  handleControllerError,
  unauthorizedResponse,
} from "../utils/responseUtils";

// Password policy configuration from environment variables
const passwordPolicy = {
  minLength: env.PASSWORD_MIN_LENGTH || 8,
  requireUppercase: env.PASSWORD_REQUIRE_UPPERCASE,
  requireLowercase: env.PASSWORD_REQUIRE_LOWERCASE,
  requireNumbers: env.PASSWORD_REQUIRE_NUMBERS,
  requireSpecialChars: env.PASSWORD_REQUIRE_SPECIAL,
  maxAge: env.PASSWORD_MAX_AGE || 90,
  preventReuse: env.PASSWORD_PREVENT_REUSE || 3,
  lockoutThreshold: env.PASSWORD_LOCKOUT_THRESHOLD || 5,
  lockoutDuration: env.PASSWORD_LOCKOUT_DURATION || 30,
  checkBreachedPasswords: env.PASSWORD_CHECK_BREACHED,
  minEntropy: env.PASSWORD_MIN_ENTROPY || 50,
};

/**
 * Request a password reset email
 */
export async function requestReset(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, requestResetSchema);
    const { email } = data;

    // Get base URL from request
    const baseUrl = new URL(c.req.url).origin;

    // Create reset token
    const token = await passwordService.createPasswordResetToken(email);

    if (!token) {
      // Always return success even if email doesn't exist to prevent user enumeration
      return successResponse(c, {
        message:
          "If your email is registered, you will receive password reset instructions",
      });
    }

    // Build reset URL
    const resetUrl = `${baseUrl}/reset-password?token=${token}`;

    // Send reset email
    await passwordService.sendPasswordResetEmail(email, resetUrl);

    return successResponse(c, {
      message:
        "If your email is registered, you will receive password reset instructions",
    });
  } catch (error) {
    return handleControllerError(c, error, "password reset request");
  }
}

/**
 * Verify a password reset token
 */
export async function verifyToken(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, verifyTokenSchema);
    const { token } = data;

    const userId = await passwordService.verifyPasswordResetToken(token);

    if (!userId) {
      return errorResponse(c, "Invalid or expired token", 400);
    }

    return successResponse(c, {
      message: "Token is valid",
    });
  } catch (error) {
    return handleControllerError(c, error, "token verification");
  }
}

/**
 * Reset password using a valid token
 */
export async function resetPassword(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, resetPasswordSchema);
    const { token, password, confirmPassword } = data;

    if (password !== confirmPassword) {
      return errorResponse(c, "Passwords don't match", 400);
    }

    // Validate password against policy
    const validation = await passwordService.validatePassword(
      password,
      passwordPolicy,
    );
    if (!validation.valid) {
      return errorResponse(
        c,
        "Password doesn't meet requirements",
        400,
        validation.errors,
      );
    }

    // Reset password
    const success = await passwordService.resetPasswordWithToken(
      token,
      password,
    );

    if (!success) {
      return errorResponse(c, "Invalid or expired token", 400);
    }

    return successResponse(c, {
      message: "Password has been reset successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "password reset");
  }
}

/**
 * Change password for an authenticated user
 */
export async function changePassword(c: Context) {
  try {
    const data = await validateRequestAndThrow(c, changePasswordSchema);
    const { currentPassword, newPassword, confirmPassword } = data;
    const user = c.get("user");

    if (!user) {
      return unauthorizedResponse(c);
    }

    if (newPassword !== confirmPassword) {
      return errorResponse(c, "Passwords don't match", 400);
    }

    // Validate password against policy
    const validation = await passwordService.validatePassword(
      newPassword,
      passwordPolicy,
    );
    if (!validation.valid) {
      return errorResponse(
        c,
        "Password doesn't meet requirements",
        400,
        validation.errors,
      );
    }

    // Change password
    const result = await passwordService.changePassword(
      user.id,
      currentPassword,
      newPassword,
    );

    if (!result.success) {
      return errorResponse(
        c,
        result.message || "Failed to change password",
        400,
      );
    }

    return successResponse(c, {
      message: "Password changed successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "password change");
  }
}
