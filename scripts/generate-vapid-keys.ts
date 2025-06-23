/**
 * Generate VAPID Keys for Web Push Notifications
 * 
 * This script generates public and private VAPID keys for use with the Web Push API.
 * The keys are used to authenticate the server when sending push notifications.
 * 
 * Usage:
 *   bun run scripts/generate-vapid-keys.ts
 */

import webPush from 'web-push';
import { logger } from '../src/utils/observability';

// Generate VAPID keys
const vapidKeys = webPush.generateVAPIDKeys();

logger.info('\n=== VAPID Keys for Web Push Notifications ===\n');
logger.info('Public Key:');
logger.info(vapidKeys.publicKey);
logger.info('\nPrivate Key:');
logger.info(vapidKeys.privateKey);
logger.info('\n=== Add these to your .env file ===\n');
logger.info('WEB_PUSH_PUBLIC_KEY=' + vapidKeys.publicKey);
logger.info('WEB_PUSH_PRIVATE_KEY=' + vapidKeys.privateKey);
logger.info('\n'); 