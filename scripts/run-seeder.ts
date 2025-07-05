#!/usr/bin/env bun

import { runSeeder } from "./seed-database";
import { logger } from "../src/utils/observability";
import { closeDatabase } from "../src/db";

async function main() {
  try {
    logger.info("🌱 Starting database seeder...");
    
    await runSeeder();
    
    logger.info("✅ Database seeding completed successfully!");
    
  } catch (error) {
    logger.error("❌ Database seeding failed:", error);
    process.exit(1);
  } finally {
    // Close database connection
    await closeDatabase();
    process.exit(0);
  }
}

// Run the seeder
main(); 