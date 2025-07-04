import { logger } from "../utils/observability";
import { env } from "./env";

// Parse environment variables or use defaults
export const config = {
  server: {
    port: env.PORT,
    host: env.HOST,
  },
  database: {
    url: env.DATABASE_URL,
  },
  jwt: {
    secret: env.JWT_SECRET,
    expiresIn: env.JWT_EXPIRES_IN,
  },
};

// Function to validate environment variables
export function validateEnv(): void {
  try {
    // Environment variables are already validated in env.ts
    logger.info("✅ Environment variables validated");

    if (
      env.NODE_ENV !== "production" &&
      env.JWT_SECRET === "dev_secret_key_do_not_use_in_production"
    ) {
      logger.warn(
        "⚠️  WARNING: Using default JWT secret key. This is insecure for production environments.",
      );
    }
  } catch (error) {
    logger.error("❌ Error validating environment variables:", { error });
    process.exit(1);
  }
}
