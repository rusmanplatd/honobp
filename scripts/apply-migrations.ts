#!/usr/bin/env bun
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { env } from '../src/config/env';
import { logger } from '../src/utils/observability';

/**
 * This script applies all pending Drizzle migrations
 */
async function applyMigrations() {
  logger.info('Applying Drizzle migrations...');
  
  try {
    // Create a PostgreSQL connection
    const migrationClient = postgres(env.DATABASE_URL, { max: 1 });
    
    // Create a Drizzle instance
    const db = drizzle(migrationClient);
    
    // Run migrations
    await migrate(db, { migrationsFolder: 'drizzle' });
    
    logger.info('Migrations applied successfully!');
    
    // Close the connection
    await migrationClient.end();
  } catch (error) {
    logger.error('Failed to apply migrations', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    process.exit(1);
  }
}

// Run the script if executed directly
if (import.meta.main) {
  applyMigrations()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
} 