import { logger } from "./observability";
import { env } from "../config/env";

/**
 * Send an SMS message
 *
 * @param phoneNumber The phone number to send the SMS to
 * @param message The message content
 * @returns Boolean indicating success or failure
 */
export async function sendSMS(
  phoneNumber: string,
  message: string,
): Promise<boolean> {
  try {
    // Check if SMS is configured
    if (!env.SMS_PROVIDER || env.SMS_PROVIDER === "none") {
      logger.warn("SMS sending attempted but no SMS provider is configured");
      return false;
    }

    // Implementation depends on the configured SMS provider
    switch (env.SMS_PROVIDER) {
      case "twilio":
        return await sendTwilioSMS(phoneNumber, message);
      case "aws-sns":
        return await sendAWSSNSSMS(phoneNumber, message);
      case "nexmo":
      case "vonage":
        return await sendVonageSMS(phoneNumber, message);
      case "messagebird":
        return await sendMessageBirdSMS(phoneNumber, message);
      case "test":
        // For testing, just log the message
        logger.info(`[TEST SMS] To: ${phoneNumber}, Message: ${message}`);
        return true;
      default:
        logger.error(`Unsupported SMS provider: ${env.SMS_PROVIDER}`);
        return false;
    }
  } catch (error) {
    logger.error("Error sending SMS", {
      error: error instanceof Error ? error.message : "Unknown error",
      phoneNumber: phoneNumber.substring(0, 4) + "****", // Log partial number for privacy
    });

    return false;
  }
}

/**
 * Send an SMS using AWS SNS
 */
async function sendAWSSNSSMS(
  phoneNumber: string,
  message: string,
): Promise<boolean> {
  try {
    // Check if AWS credentials are configured
    if (!env.SMS_AWS_ACCESS_KEY || !env.SMS_AWS_SECRET_KEY) {
      logger.error("AWS SNS credentials not configured");
      return false;
    }

    if (!env.SMS_AWS_REGION) {
      logger.error("AWS SNS region not configured");
      return false;
    }

    // Format the phone number
    const formattedPhoneNumber = phoneNumber.startsWith("+")
      ? phoneNumber
      : `+${phoneNumber}`;

    // Prepare the request to AWS SNS
    const snsEndpoint = `https://sns.${env.SMS_AWS_REGION}.amazonaws.com/`;

    // Create AWS signature (simplified version)
    const timestamp = new Date().toISOString();
    const params = new URLSearchParams();
    params.append("Action", "Publish");
    params.append("PhoneNumber", formattedPhoneNumber);
    params.append("Message", message);
    params.append("Version", "2010-03-31");

    const response = await fetch(snsEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `AWS4-HMAC-SHA256 Credential=${env.SMS_AWS_ACCESS_KEY}/${timestamp.split("T")[0]}/${env.SMS_AWS_REGION}/sns/aws4_request`,
      },
      body: params,
    });

    if (response.ok) {
      logger.info("SMS sent successfully via AWS SNS", {
        phoneNumber: formattedPhoneNumber.substring(0, 4) + "****",
      });
      return true;
    } else {
      logger.error("Failed to send SMS via AWS SNS", {
        statusCode: response.status,
        statusText: response.statusText,
      });
      return false;
    }
  } catch (error) {
    logger.error("Error sending AWS SNS SMS", {
      error: error instanceof Error ? error.message : "Unknown error",
      phoneNumber: phoneNumber.substring(0, 4) + "****",
    });
    return false;
  }
}

/**
 * Send an SMS using Vonage (formerly Nexmo)
 */
async function sendVonageSMS(
  phoneNumber: string,
  message: string,
): Promise<boolean> {
  try {
    // Check if Vonage credentials are configured
    if (!env.SMS_VONAGE_API_KEY || !env.SMS_VONAGE_API_SECRET) {
      logger.error("Vonage credentials not configured");
      return false;
    }

    if (!env.SMS_FROM) {
      logger.error("SMS_FROM not configured");
      return false;
    }

    // Format the phone number
    const formattedPhoneNumber = phoneNumber.startsWith("+")
      ? phoneNumber.slice(1)
      : phoneNumber;

    // Prepare the request to Vonage API
    const vonageApiUrl = "https://rest.nexmo.com/sms/json";

    const requestBody = {
      api_key: env.SMS_VONAGE_API_KEY,
      api_secret: env.SMS_VONAGE_API_SECRET,
      to: formattedPhoneNumber,
      from: env.SMS_FROM,
      text: message,
    };

    const response = await fetch(vonageApiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    const data = (await response.json()) as {
      messages: Array<{
        status: string;
        "message-id": string;
        "error-text"?: string;
      }>;
    };

    if (response.ok && data.messages?.[0]?.status === "0") {
      logger.info("SMS sent successfully via Vonage", {
        phoneNumber: formattedPhoneNumber.substring(0, 4) + "****",
        messageId: data.messages[0]["message-id"],
      });
      return true;
    } else {
      logger.error("Failed to send SMS via Vonage", {
        statusCode: response.status,
        error: data.messages?.[0]?.["error-text"] || "Unknown error",
      });
      return false;
    }
  } catch (error) {
    logger.error("Error sending Vonage SMS", {
      error: error instanceof Error ? error.message : "Unknown error",
      phoneNumber: phoneNumber.substring(0, 4) + "****",
    });
    return false;
  }
}

/**
 * Send an SMS using MessageBird
 */
async function sendMessageBirdSMS(
  phoneNumber: string,
  message: string,
): Promise<boolean> {
  try {
    // Check if MessageBird credentials are configured
    if (!env.SMS_MESSAGEBIRD_ACCESS_KEY) {
      logger.error("MessageBird access key not configured");
      return false;
    }

    if (!env.SMS_FROM) {
      logger.error("SMS_FROM not configured");
      return false;
    }

    // Format the phone number
    const formattedPhoneNumber = phoneNumber.startsWith("+")
      ? phoneNumber
      : `+${phoneNumber}`;

    // Prepare the request to MessageBird API
    const messageBirdApiUrl = "https://rest.messagebird.com/messages";

    const requestBody = {
      originator: env.SMS_FROM,
      recipients: [formattedPhoneNumber],
      body: message,
    };

    const response = await fetch(messageBirdApiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `AccessKey ${env.SMS_MESSAGEBIRD_ACCESS_KEY}`,
      },
      body: JSON.stringify(requestBody),
    });

    const data = (await response.json()) as {
      id: string;
      href: string;
      errors?: Array<{
        code: number;
        description: string;
      }>;
    };

    if (response.ok && data.id) {
      logger.info("SMS sent successfully via MessageBird", {
        phoneNumber: formattedPhoneNumber.substring(0, 4) + "****",
        messageId: data.id,
      });
      return true;
    } else {
      logger.error("Failed to send SMS via MessageBird", {
        statusCode: response.status,
        errors: data.errors,
      });
      return false;
    }
  } catch (error) {
    logger.error("Error sending MessageBird SMS", {
      error: error instanceof Error ? error.message : "Unknown error",
      phoneNumber: phoneNumber.substring(0, 4) + "****",
    });
    return false;
  }
}

/**
 * Send an SMS using Twilio
 */
async function sendTwilioSMS(
  phoneNumber: string,
  message: string,
): Promise<boolean> {
  try {
    // Check if Twilio credentials are configured
    if (!env.SMS_TWILIO_ACCOUNT_SID || !env.SMS_TWILIO_AUTH_TOKEN) {
      logger.error("Twilio credentials not configured");
      return false;
    }

    if (!env.SMS_FROM) {
      logger.error("SMS_FROM not configured");
      return false;
    }

    // Format the phone number if needed (ensure it has + prefix)
    const formattedPhoneNumber = phoneNumber.startsWith("+")
      ? phoneNumber
      : `+${phoneNumber}`;

    // Prepare the request to Twilio API
    const twilioApiUrl = `https://api.twilio.com/2010-04-01/Accounts/${env.SMS_TWILIO_ACCOUNT_SID}/Messages.json`;

    // Create form data for the request
    const formData = new URLSearchParams();
    formData.append("To", formattedPhoneNumber);
    formData.append("From", env.SMS_FROM);
    formData.append("Body", message);

    // Create authorization header (Basic auth)
    const authHeader =
      "Basic " +
      Buffer.from(
        `${env.SMS_TWILIO_ACCOUNT_SID}:${env.SMS_TWILIO_AUTH_TOKEN}`,
      ).toString("base64");

    // Send the request to Twilio using fetch
    const response = await fetch(twilioApiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: authHeader,
      },
      body: formData,
    });

    // Parse the response
    const data = (await response.json()) as {
      sid: string;
      error_code?: string;
      error_message?: string;
    };

    // Check if the request was successful
    if (response.ok) {
      logger.info("SMS sent successfully via Twilio", {
        phoneNumber: formattedPhoneNumber.substring(0, 4) + "****",
        messageId: data.sid,
      });
      return true;
    } else {
      logger.error("Failed to send SMS via Twilio", {
        statusCode: response.status,
        responseData: data,
      });
      return false;
    }
  } catch (error) {
    logger.error("Error sending Twilio SMS", {
      error: error instanceof Error ? error.message : "Unknown error",
      phoneNumber: phoneNumber.substring(0, 4) + "****",
    });

    return false;
  }
}
