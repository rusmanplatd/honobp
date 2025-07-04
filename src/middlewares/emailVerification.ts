import type { Context, Next } from "hono";
import { EmailVerificationService } from "../services/email-verification.service";
import { env } from "../config/env";
import { logger } from "../utils/observability";

const emailVerificationService = new EmailVerificationService();

/**
 * Middleware to check if email verification is required and the user's email is verified
 */
export const requireEmailVerification = async (c: Context, next: Next) => {
  // Skip if email verification is not required
  if (env.REQUIRE_EMAIL_VERIFICATION !== "true") {
    return await next();
  }

  try {
    // Get user from context (set by auth middleware)
    const user = c.get("user");

    if (!user) {
      return c.json(
        {
          success: false,
          message: "Authentication required",
        },
        401,
      );
    }

    // Check if email is verified
    const isVerified = await emailVerificationService.isEmailVerified(user.id);

    if (!isVerified) {
      return c.json(
        {
          success: false,
          message: "Email verification required",
          requiresVerification: true,
        },
        403,
      );
    }

    // Continue if email is verified
    await next();
  } catch (error) {
    logger.error("Error checking email verification", {
      error: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
    });

    return c.json(
      {
        success: false,
        message: "Error checking email verification",
      },
      500,
    );
  }
};
