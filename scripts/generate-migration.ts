#!/usr/bin/env bun
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { env } from '../src/config/env';

// Create a separate connection for running migrations
const migrationClient = postgres(env.DATABASE_URL);
const migrationDb = drizzle(migrationClient);

async function main() {
  console.log('Generating migration...');
  
  try {
    // Run the migration
    await migrate(migrationDb, { migrationsFolder: './drizzle' });
    console.log('Migration generated successfully!');
  } catch (error) {
    console.error('Error generating migration:', error);
    process.exit(1);
  } finally {
    // Close the connection
    await migrationClient.end();
  }
}

main();