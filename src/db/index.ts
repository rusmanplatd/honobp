import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "./schema";
import { env } from "../config/env";
import { logger } from "../utils/observability";

// Create postgres client using Bun's postgres
const client = postgres(env.DATABASE_URL, {
  max: 10,
  idle_timeout: 20,
  connect_timeout: 10,
  prepare: false,
  onnotice: (notice) => {
    logger.debug("PostgreSQL notice", { notice });
  },
  onparameter: (key, value) => {
    logger.debug("PostgreSQL parameter", { key, value });
  },
  debug: (_connection, query, params) => {
    logger.debug("PostgreSQL query", {
      query: query
        .split("\n")
        .map((line) => line.trim())
        .join(" ")
        .replace(/\s+/g, " "),
      params,
    });
  },
});

// Create drizzle instance with all schema tables
export const db = drizzle(client, { schema });

/**
 * Run database migrations
 */
export async function runMigrations() {
  logger.info("Running database migrations...");

  const migrationClient = postgres(env.DATABASE_URL, { max: 1 });
  const migrationDb = drizzle(migrationClient);

  try {
    await migrate(migrationDb, { migrationsFolder: "drizzle" });
    logger.info("Database migrations completed successfully");
  } catch (error) {
    logger.error("Database migration failed", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    throw error;
  } finally {
    await migrationClient.end();
  }
}

/**
 * Close database connection
 */
export async function closeDatabase() {
  try {
    await client.end();
    logger.info("Database connection closed");
  } catch (error) {
    logger.error("Failed to close database connection", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
}

// Export schema for use in other modules
export { schema };
