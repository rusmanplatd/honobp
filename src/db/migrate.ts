import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { env } from '../config/env';
import { logger } from '../utils/observability';

async function runMigration() {
  logger.info('Starting database migration...');
  
  // Create a PostgreSQL connection using postgres-js
  const client = postgres(env.DATABASE_URL, { max: 1 });
  
  // Create a Drizzle instance
  const db = drizzle(client);
  
  // Run migrations
  try {
    await migrate(db, { migrationsFolder: 'drizzle' });
    logger.info('Migration completed successfully!');
  } catch (error) {
    logger.error('Migration failed:', { error });
    process.exit(1);
  } finally {
    // Close the connection
    await client.end();
  }
}

// Run the migration if this file is executed directly
if (import.meta.main) {
  runMigration()
    .then(() => {
      logger.info('Migration process completed.');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('Migration process failed:', { error });
      process.exit(1);
    });
}

export { runMigration }; 