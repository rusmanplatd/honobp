#!/usr/bin/env bun
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { env } from '../src/config/env';
import { logger } from '../src/utils/observability';

/**
 * This script updates the database schema to reflect changes in the Drizzle schema
 */
async function updateSchema() {
  logger.info('Updating database schema...');
  
  try {
    // Create a PostgreSQL connection
    const migrationClient = postgres(env.DATABASE_URL, { max: 1 });
    
    // Create a Drizzle instance
    const db = drizzle(migrationClient);
    
    // Run migrations
    await migrate(db, { migrationsFolder: 'drizzle' });
    
    logger.info('Database schema updated successfully!');
    
    // Close the connection
    await migrationClient.end();
  } catch (error) {
    logger.error('Failed to update database schema', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    process.exit(1);
  }
}

// Run the script if executed directly
if (import.meta.main) {
  updateSchema()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
} 