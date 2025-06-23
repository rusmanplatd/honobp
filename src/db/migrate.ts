import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { db } from './index';
import { logger } from '../utils/observability';

/**
 * Run database migrations
 */
export async function runMigrations() {
  try {
    logger.info('Running migrations...');
    await migrate(db, { migrationsFolder: 'drizzle' });
    logger.info('Migrations completed successfully');
  } catch (error) {
    logger.error('Migration failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    throw error;
  }
}

export default runMigrations;

/**
 * Run migrations when this file is executed directly
 */
if (import.meta.main) {
  runMigrations()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}     