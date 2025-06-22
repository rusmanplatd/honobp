import { cleanupExpiredBlacklistedTokens } from '../utils/jwt';
import { db } from '../db';
import { refreshTokens } from '../db/schema';
import { lt } from 'drizzle-orm';
import { logger } from '../utils/observability';

/**
 * Cleanup expired tokens job
 * This job should be run periodically (e.g., daily) to clean up:
 * 1. Expired blacklisted tokens
 * 2. Expired refresh tokens
 */
export async function cleanupExpiredTokens(): Promise<void> {
  try {
    logger.info('Starting token cleanup job');
    
    // Clean up expired blacklisted tokens
    const blacklistedCount = await cleanupExpiredBlacklistedTokens();
    logger.info(`Cleaned up ${blacklistedCount} expired blacklisted tokens`);
    
    // Clean up expired refresh tokens
    const refreshResult = await db.delete(refreshTokens)
      .where(lt(refreshTokens.expiresAt, new Date()))
      .returning();
    
    logger.info(`Cleaned up ${refreshResult.length} expired refresh tokens`);
    
    logger.info('Token cleanup job completed');
  } catch (error) {
    logger.error('Error in token cleanup job', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
  }
}

// If this file is run directly, execute the cleanup
if (require.main === module) {
  cleanupExpiredTokens()
    .then(() => process.exit(0))
    .catch((error) => {
      logger.error('Failed to run token cleanup job', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      process.exit(1);
    });
} 