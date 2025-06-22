import { logger } from './observability';
import { env } from '../config/env';

/**
 * Send an SMS message
 * 
 * @param phoneNumber The phone number to send the SMS to
 * @param message The message content
 * @returns Boolean indicating success or failure
 */
export async function sendSMS(phoneNumber: string, message: string): Promise<boolean> {
  try {
    // Check if SMS is configured
    if (!env.SMS_PROVIDER || env.SMS_PROVIDER === 'none') {
      logger.warn('SMS sending attempted but no SMS provider is configured');
      return false;
    }
    
    // Implementation depends on the configured SMS provider
    switch (env.SMS_PROVIDER) {
      case 'twilio':
        return await sendTwilioSMS(phoneNumber, message);
      case 'test':
        // For testing, just log the message
        logger.info(`[TEST SMS] To: ${phoneNumber}, Message: ${message}`);
        return true;
      default:
        logger.error(`Unsupported SMS provider: ${env.SMS_PROVIDER}`);
        return false;
    }
  } catch (error) {
    logger.error('Error sending SMS', {
      error: error instanceof Error ? error.message : 'Unknown error',
      phoneNumber: phoneNumber.substring(0, 4) + '****', // Log partial number for privacy
    });
    
    return false;
  }
}

/**
 * Send an SMS using Twilio
 * This is a placeholder implementation
 */
async function sendTwilioSMS(phoneNumber: string, message: string): Promise<boolean> {
  try {
    // In a real implementation, you would use the Twilio SDK here
    // For now, we'll just log that it would have been sent
    logger.info(`Would send SMS via Twilio to ${phoneNumber}`);
    
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 100));
    
    return true;
  } catch (error) {
    logger.error('Error sending Twilio SMS', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return false;
  }
} 