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

// Generate VAPID keys
const vapidKeys = webPush.generateVAPIDKeys();

console.log('\n=== VAPID Keys for Web Push Notifications ===\n');
console.log('Public Key:');
console.log(vapidKeys.publicKey);
console.log('\nPrivate Key:');
console.log(vapidKeys.privateKey);
console.log('\n=== Add these to your .env file ===\n');
console.log('WEB_PUSH_PUBLIC_KEY=' + vapidKeys.publicKey);
console.log('WEB_PUSH_PRIVATE_KEY=' + vapidKeys.privateKey);
console.log('\n'); 