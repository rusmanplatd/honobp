import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { env } from '../config/env';

async function runMigration() {
  console.log('Starting database migration...');
  
  // Create a PostgreSQL connection using postgres-js
  const client = postgres(env.DATABASE_URL, { max: 1 });
  
  // Create a Drizzle instance
  const db = drizzle(client);
  
  // Run migrations
  try {
    await migrate(db, { migrationsFolder: 'drizzle' });
    console.log('Migration completed successfully!');
  } catch (error) {
    console.error('Migration failed:', error);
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
      console.log('Migration process completed.');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Migration process failed:', error);
      process.exit(1);
    });
}

export { runMigration }; 