import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { db } from './index';
import { logger } from '../utils/observability';

/**
 * Run database migrations
 */
export async function runMigrations() {
  logger.info('Running database migrations...');
  
  try {
    await migrate(db, { migrationsFolder: 'drizzle' });
    logger.info('Database migrations completed successfully');
  } catch (error) {
    logger.error('Database migration failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}

/**
 * Run migrations when this file is executed directly
 */
if (import.meta.main) {
  runMigrations()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
} 