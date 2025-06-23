#!/usr/bin/env bun
import { db } from '../src/db';
import { users, notifications, mfaVerificationCodes } from '../src/db/schema';
import { eq } from 'drizzle-orm';
import { logger } from '../src/utils/observability';

/**
 * This script verifies that the Drizzle schema is working correctly
 * by performing some basic database operations
 */
async function verifySchema() {
  logger.info('Verifying Drizzle schema...');
  
  try {
    // Try to query users
    logger.info('Querying users...');
    const userCount = await db.query.users.findMany({
      limit: 5
    });
    logger.info(`Found ${userCount.length} users`);
    
    // Try to query notifications
    logger.info('Querying notifications...');
    const notificationCount = await db.query.notifications.findMany({
      limit: 5
    });
    logger.info(`Found ${notificationCount.length} notifications`);
    
    // Try to query MFA verification codes
    logger.info('Querying MFA verification codes...');
    const mfaCount = await db.query.mfaVerificationCodes.findMany({
      limit: 5
    });
    logger.info(`Found ${mfaCount.length} MFA verification codes`);
    
    logger.info('Schema verification completed successfully!');
  } catch (error) {
    logger.error('Schema verification failed', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    process.exit(1);
  }
}

// Run the script if executed directly
if (import.meta.main) {
  verifySchema()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
} 