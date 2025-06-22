import { runMigrations } from '../src/db/migrate';
import { seed } from '../src/db/seed';

async function init() {
  console.log('🚀 Initializing database...');
  
  try {
    // Run migrations
    await runMigrations();
    
    // Seed database
    await seed();
    
    console.log('✅ Database initialization completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Database initialization failed:', error);
    process.exit(1);
  }
}

init(); 