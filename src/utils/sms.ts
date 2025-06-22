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
 */
async function sendTwilioSMS(phoneNumber: string, message: string): Promise<boolean> {
  try {
    // Check if Twilio credentials are configured
    if (!env.SMS_TWILIO_ACCOUNT_SID || !env.SMS_TWILIO_AUTH_TOKEN) {
      logger.error('Twilio credentials not configured');
      return false;
    }

    if (!env.SMS_FROM) {
      logger.error('SMS_FROM not configured');
      return false;
    }

    // Format the phone number if needed (ensure it has + prefix)
    const formattedPhoneNumber = phoneNumber.startsWith('+') ? phoneNumber : `+${phoneNumber}`;
    
    // Prepare the request to Twilio API
    const twilioApiUrl = `https://api.twilio.com/2010-04-01/Accounts/${env.SMS_TWILIO_ACCOUNT_SID}/Messages.json`;
    
    // Create form data for the request
    const formData = new URLSearchParams();
    formData.append('To', formattedPhoneNumber);
    formData.append('From', env.SMS_FROM);
    formData.append('Body', message);
    
    // Create authorization header (Basic auth)
    const authHeader = 'Basic ' + Buffer.from(`${env.SMS_TWILIO_ACCOUNT_SID}:${env.SMS_TWILIO_AUTH_TOKEN}`).toString('base64');
    
    // Send the request to Twilio using fetch
    const response = await fetch(twilioApiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': authHeader
      },
      body: formData
    });
    
    // Parse the response
    const data = await response.json() as { sid: string; error_code?: string; error_message?: string };
    
    // Check if the request was successful
    if (response.ok) {
      logger.info('SMS sent successfully via Twilio', {
        phoneNumber: formattedPhoneNumber.substring(0, 4) + '****',
        messageId: data.sid
      });
      return true;
    } else {
      logger.error('Failed to send SMS via Twilio', {
        statusCode: response.status,
        responseData: data
      });
      return false;
    }
  } catch (error) {
    logger.error('Error sending Twilio SMS', {
      error: error instanceof Error ? error.message : 'Unknown error',
      phoneNumber: phoneNumber.substring(0, 4) + '****'
    });
    
    return false;
  }
} 