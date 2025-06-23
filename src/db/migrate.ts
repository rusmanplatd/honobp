import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { env } from '../config/env';

async function runMigration() {
  console.log('Starting database migration...');
  
  // Create a PostgreSQL connection pool
  const pool = new Pool({
    connectionString: env.DATABASE_URL,
  });
  
  // Create a Drizzle instance
  const db = drizzle(pool);
  
  // Run migrations
  try {
    await migrate(db, { migrationsFolder: 'drizzle' });
    console.log('Migration completed successfully!');
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    // Close the pool
    await pool.end();
  }
}

// Run the migration if this file is executed directly
if (require.main === module) {
  runMigration()
    .then(() => {
      console.log('Migration process completed.');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Migration process failed:', error);
      process.exit(1);
    });
}

export { runMigration }; 