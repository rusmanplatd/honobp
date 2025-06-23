import { db } from '../src/db';
import { tenants, users, roles, permissions } from '../src/db/schema';
import { logger } from '../src/utils/observability';

async function checkSchema() {
  try {
    logger.info('Checking database schema...');
    
    // Check tenants table
    const tenant = await db.select().from(tenants).limit(1);
    logger.info('Tenant ID type:', { type: typeof tenant[0]?.id });
    logger.info('Tenant sample:', { tenant: tenant[0] });
    
    // Check users table
    const user = await db.select().from(users).limit(1);
    logger.info('\nUser ID type:', { type: typeof user[0]?.id });
    logger.info('User sample:', { user: user[0] });
    
    // Check roles table
    const role = await db.select().from(roles).limit(1);
    logger.info('\nRole ID type:', { type: typeof role[0]?.id });
    logger.info('Role sample:', { role: role[0] });
    
    // Check permissions table
    const permission = await db.select().from(permissions).limit(1);
    logger.info('\nPermission ID type:', { type: typeof permission[0]?.id });
    logger.info('Permission sample:', { permission: permission[0] });
    
  } catch (error) {
    logger.error('Error checking schema:', { error });
  }
}

checkSchema().then(() => {
  logger.info('Schema check complete');
  process.exit(0);
}).catch(err => {
  logger.error('Schema check failed:', { error: err });
  process.exit(1);
});