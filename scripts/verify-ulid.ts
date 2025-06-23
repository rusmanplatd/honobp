import { db } from '../src/db';
import { tenants, users, roles, permissions } from '../src/db/schema';
import { ulid, decodeTime } from 'ulid';
import { logger } from '../src/utils/observability';

// Function to check if a string is a valid ULID
function isValidULID(id: string): boolean {
  // ULIDs are 26 characters long
  if (id.length !== 26) {
    return false;
  }
  
  // ULIDs are case-insensitive and use Crockford's base32 (excludes I, L, O, U)
  const validChars = /^[0123456789ABCDEFGHJKMNPQRSTVWXYZ]+$/i;
  if (!validChars.test(id)) {
    return false;
  }
  
  try {
    // Try to decode the timestamp from the ULID
    const timestamp = decodeTime(id);
    // Should be a reasonable timestamp (after 2000-01-01)
    return timestamp > 946684800000;
  } catch (error) {
    return false;
  }
}

async function verifyULIDs() {
  try {
    logger.info('Verifying ULIDs...');
    
    // Check tenants table
    const tenant = await db.select().from(tenants).limit(1);
    if (tenant.length > 0) {
      const tenantId = tenant[0].id;
      logger.info(`Tenant ID: ${tenantId}`);
      logger.info(`Is valid ULID: ${isValidULID(tenantId)}`);
      if (isValidULID(tenantId)) {
        const timestamp = new Date(decodeTime(tenantId));
        logger.info(`ULID timestamp: ${timestamp.toISOString()}`);
      }
    }
    
    // Check users table
    const user = await db.select().from(users).limit(1);
    if (user.length > 0) {
      const userId = user[0].id;
      logger.info(`\nUser ID: ${userId}`);
      logger.info(`Is valid ULID: ${isValidULID(userId)}`);
      if (isValidULID(userId)) {
        const timestamp = new Date(decodeTime(userId));
        logger.info(`ULID timestamp: ${timestamp.toISOString()}`);
      }
    }
    
    // Check roles table
    const role = await db.select().from(roles).limit(1);
    if (role.length > 0) {
      const roleId = role[0].id;
      logger.info(`\nRole ID: ${roleId}`);
      logger.info(`Is valid ULID: ${isValidULID(roleId)}`);
      if (isValidULID(roleId)) {
        const timestamp = new Date(decodeTime(roleId));
        logger.info(`ULID timestamp: ${timestamp.toISOString()}`);
      }
    }
    
    // Check permissions table
    const permission = await db.select().from(permissions).limit(1);
    if (permission.length > 0) {
      const permissionId = permission[0].id;
      logger.info(`\nPermission ID: ${permissionId}`);
      logger.info(`Is valid ULID: ${isValidULID(permissionId)}`);
      if (isValidULID(permissionId)) {
        const timestamp = new Date(decodeTime(permissionId));
        logger.info(`ULID timestamp: ${timestamp.toISOString()}`);
      }
    }
    
    // Generate a new ULID for comparison
    const newUlid = ulid();
    logger.info(`\nNewly generated ULID: ${newUlid}`);
    logger.info(`Is valid ULID: ${isValidULID(newUlid)}`);
    const newTimestamp = new Date(decodeTime(newUlid));
    logger.info(`ULID timestamp: ${newTimestamp.toISOString()}`);
    
  } catch (error) {
    logger.error('Error verifying ULIDs:', { error });
  }
}

verifyULIDs().then(() => {
  logger.info('\nULID verification complete');
  process.exit(0);
}).catch(err => {
  logger.error('ULID verification failed:', { error: err });
  process.exit(1);
}); 