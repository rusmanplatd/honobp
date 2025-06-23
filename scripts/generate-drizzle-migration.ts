#!/usr/bin/env bun
import { exec } from 'child_process';
import { logger } from '../src/utils/observability';

/**
 * This script generates a new Drizzle migration based on schema changes
 */
async function generateMigration() {
  logger.info('Generating Drizzle migration...');
  
  return new Promise<void>((resolve, reject) => {
    // Use drizzle-kit to generate the migration
    exec('bunx drizzle-kit generate:pg', (error, stdout, stderr) => {
      if (error) {
        logger.error('Failed to generate migration', {
          error: error.message,
          stderr
        });
        reject(error);
        return;
      }
      
      logger.info('Migration generated successfully', { stdout });
      resolve();
    });
  });
}

// Run the script if executed directly
if (import.meta.main) {
  generateMigration()
    .then(() => {
      logger.info('Migration generation completed');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('Migration generation failed', { error });
      process.exit(1);
    });
} 