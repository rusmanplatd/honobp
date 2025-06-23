#!/usr/bin/env bun
/// <reference types="bun-types" />

import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '../src/config/env';
import { logger } from '../src/utils/observability';

async function generateMigration() {
  logger.info('Generating migration...');
  
  try {
    // Create a PostgreSQL connection using postgres-js
    const migrationClient = postgres(env.DATABASE_URL, { max: 1 });
    
    // Create a Drizzle instance
    const db = drizzle(migrationClient);
    
    // Generate migration
    await migrate(db, { migrationsFolder: 'drizzle' });
    
    logger.info('Migration generated successfully!');
    
    // Close the connection
    await migrationClient.end();
  } catch (error) {
    logger.error('Failed to generate migration', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    process.exit(1);
  }
}

// Run the migration generator if this file is executed directly
if (import.meta.main) {
  generateMigration()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}