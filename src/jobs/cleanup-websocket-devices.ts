import { NotificationService } from '../services/notification.service';
import { logger } from '../utils/observability';

const notificationService = new NotificationService();

/**
 * Clean up inactive WebSocket devices
 * This job removes WebSocket devices that have been inactive for a specified period
 */
export async function cleanupWebSocketDevices(): Promise<void> {
  try {
    logger.info('Starting cleanup of inactive WebSocket devices');
    
    // Calculate cutoff date (30 days ago)
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);
    
    // Perform cleanup
    const deletedCount = await notificationService.cleanupInactiveWebSocketDevices(cutoffDate);
    
    logger.info(`Cleaned up ${deletedCount} inactive WebSocket devices`);
  } catch (error) {
    logger.error('Error cleaning up WebSocket devices', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
  }
} 