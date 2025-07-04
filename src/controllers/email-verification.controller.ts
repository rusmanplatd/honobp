import type { Context } from "hono";
import * as emailVerificationService from "../services/email-verification.service";
import { env } from "../config/env";
import { verifyEmailSchema } from "../schemas/email-verification.schema";
import {
  successResponse,
  errorResponse,
  handleControllerError,
} from "../utils/responseUtils";
import { validateRequestAndThrow } from "../utils/validator";

/**
 * Verify email with token
 */
export async function verifyEmail(c: Context) {
  try {
    const { token } = await validateRequestAndThrow(c, verifyEmailSchema);

    const success = await emailVerificationService.verifyEmail(token);

    if (!success) {
      return errorResponse(c, "Invalid or expired verification token", 400);
    }

    return successResponse(c, {
      message: "Email verified successfully",
    });
  } catch (error) {
    return handleControllerError(c, error, "email verification");
  }
}

/**
 * Resend verification email to current user
 */
export async function resendVerificationEmail(c: Context) {
  try {
    const user = c.get("user");

    // Check if email is already verified
    const isVerified = await emailVerificationService.isEmailVerified(user.id);

    if (isVerified) {
      return errorResponse(c, "Email is already verified", 400);
    }

    // Generate verification URL
    const verificationUrl = `${env.APP_URL}/verify-email`;

    // Resend verification email
    const success = await emailVerificationService.resendVerificationEmail(
      user.id,
      verificationUrl,
    );

    if (!success) {
      return errorResponse(c, "Failed to send verification email", 500);
    }

    return successResponse(c, {
      message: "Verification email sent",
    });
  } catch (error) {
    return handleControllerError(c, error, "resending verification email");
  }
}

/**
 * Check if current user's email is verified
 */
export async function checkEmailVerificationStatus(c: Context) {
  try {
    const user = c.get("user");

    const verified = await emailVerificationService.isEmailVerified(user.id);

    return successResponse(c, { verified });
  } catch (error) {
    return handleControllerError(c, error, "checking verification status");
  }
}
