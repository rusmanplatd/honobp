import { db } from '../src/db';
import { tenants, users, roles, permissions } from '../src/db/schema';

async function checkSchema() {
  try {
    console.log('Checking database schema...');
    
    // Check tenants table
    const tenant = await db.select().from(tenants).limit(1);
    console.log('Tenant ID type:', typeof tenant[0]?.id);
    console.log('Tenant sample:', tenant[0]);
    
    // Check users table
    const user = await db.select().from(users).limit(1);
    console.log('\nUser ID type:', typeof user[0]?.id);
    console.log('User sample:', user[0]);
    
    // Check roles table
    const role = await db.select().from(roles).limit(1);
    console.log('\nRole ID type:', typeof role[0]?.id);
    console.log('Role sample:', role[0]);
    
    // Check permissions table
    const permission = await db.select().from(permissions).limit(1);
    console.log('\nPermission ID type:', typeof permission[0]?.id);
    console.log('Permission sample:', permission[0]);
    
  } catch (error) {
    console.error('Error checking schema:', error);
  }
}

checkSchema().then(() => {
  console.log('Schema check complete');
  process.exit(0);
}).catch(err => {
  console.error('Schema check failed:', err);
  process.exit(1);
});