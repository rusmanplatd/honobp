import { db } from "../db";
import {
  mfaSettings,
  totpDevices,
  smsDevices,
  mfaVerificationCodes,
  users,
} from "../db/schema";
import { eq, and, gt, desc } from "drizzle-orm";
import { authenticator } from "otplib";
import * as qrcode from "qrcode";
import { env } from "../config/env";
import { logger } from "../utils/observability";
import { nanoid } from "nanoid";
import { sendSMS } from "../utils/sms";
import {
  calculateLoginRisk,
  requiresAdditionalVerification,
} from "../utils/loginRisk";

// Supported MFA methods
export const MFAMethod = {
  TOTP: "totp",
  SMS: "sms",
  EMAIL: "email",
  BACKUP: "backup",
  WEBAUTHN: "webauthn",
} as const;

// MFA method type
export type MFAMethodType = (typeof MFAMethod)[keyof typeof MFAMethod];

/**
 * Initialize TOTP setup for a user
 */
export async function initializeTOTP(
  userId: string,
  deviceName: string = "Default Device",
) {
  // Generate a secret
  const secret = authenticator.generateSecret();

  // Save the unverified TOTP device
  const [device] = await db
    .insert(totpDevices)
    .values({
      userId,
      secret,
      name: deviceName,
      verified: false,
    })
    .returning();

  return device;
}

/**
 * Verify TOTP token and complete setup
 */
export async function verifyAndCompleteTOTPSetup(
  userId: string,
  deviceId: string,
  token: string,
) {
  // Get the device
  const device = await db.query.totpDevices.findFirst({
    where: eq(totpDevices.id, deviceId),
  });

  if (!device || device.userId !== userId) {
    return { success: false, message: "Device not found" };
  }

  // Verify the token
  const isValid = authenticator.verify({
    token,
    secret: device.secret,
  });

  if (!isValid) {
    return { success: false, message: "Invalid token" };
  }

  // Mark the device as verified
  await db
    .update(totpDevices)
    .set({ verified: true })
    .where(eq(totpDevices.id, deviceId));

  // Enable MFA for the user
  await enableMFA(userId, MFAMethod.TOTP);

  return { success: true, message: "TOTP setup completed successfully" };
}

/**
 * Verify TOTP token for authentication
 */
export async function verifyTOTP(userId: string, token: string) {
  // Get the user's verified TOTP devices
  const devices = await db.query.totpDevices.findMany({
    where: (fields) =>
      and(eq(fields.userId, userId), eq(fields.verified, true)),
  });

  if (devices.length === 0) {
    return { success: false, message: "No verified TOTP devices found" };
  }

  // Try to verify with any of the user's devices
  for (const device of devices) {
    const isValid = authenticator.verify({
      token,
      secret: device.secret,
    });

    if (isValid) {
      return { success: true, message: "TOTP verification successful" };
    }
  }

  return { success: false, message: "Invalid token" };
}

/**
 * Generate QR code for TOTP setup
 */
export async function generateTOTPQRCode(
  userId: string,
  deviceId: string,
  email: string,
) {
  // Get the device
  const device = await db.query.totpDevices.findFirst({
    where: eq(totpDevices.id, deviceId),
  });

  if (!device || device.userId !== userId) {
    return { success: false, message: "Device not found" };
  }

  // Generate the otpauth URL
  const otpauthUrl = authenticator.keyuri(email, env.MFA_ISSUER, device.secret);

  // Generate QR code
  try {
    const qrCodeDataUrl = await qrcode.toDataURL(otpauthUrl);
    return {
      success: true,
      qrCode: qrCodeDataUrl,
      secret: device.secret,
    };
  } catch (error) {
    logger.error("Error generating QR code", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      deviceId,
    });
    return { success: false, message: "Failed to generate QR code" };
  }
}

/**
 * Initialize SMS-based MFA for a user
 */
export async function initializeSMS(userId: string, phoneNumber: string) {
  try {
    // Validate phone number (basic validation)
    if (!phoneNumber.match(/^\+[1-9]\d{1,14}$/)) {
      return {
        success: false,
        message:
          "Invalid phone number format. Use international format (e.g., +12025550123)",
      };
    }

    // Check if phone number is already registered
    const existingDevice = await db.query.smsDevices.findFirst({
      where: eq(smsDevices.phoneNumber, phoneNumber),
    });

    if (existingDevice && existingDevice.userId !== userId) {
      return {
        success: false,
        message: "Phone number is already registered by another user",
      };
    }

    // Create or update SMS device
    if (existingDevice) {
      await db
        .update(smsDevices)
        .set({
          verified: false,
          updatedAt: new Date(),
        })
        .where(eq(smsDevices.id, existingDevice.id));

      return {
        success: true,
        deviceId: existingDevice.id,
        message: "SMS verification code sent",
      };
    }

    // Create new device
    const [device] = await db
      .insert(smsDevices)
      .values({
        userId,
        phoneNumber,
        verified: false,
      })
      .returning();

    if (!device) {
      return { success: false, message: "Failed to create SMS device" };
    }

    // Generate and send verification code
    await sendSMSVerificationCode(userId, device.id);

    return {
      success: true,
      deviceId: device.id,
      message: "SMS verification code sent",
    };
  } catch (error) {
    logger.error("Error initializing SMS MFA", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      phoneNumber: phoneNumber.substring(0, 6) + "****", // Log partial number for privacy
    });
    return {
      success: false,
      message: "Failed to initialize SMS authentication",
    };
  }
}

/**
 * Send SMS verification code
 */
export async function sendSMSVerificationCode(
  userId: string,
  deviceId: string,
) {
  try {
    // Get the device
    const device = await db.query.smsDevices.findFirst({
      where: eq(smsDevices.id, deviceId),
    });

    if (!device || device.userId !== userId) {
      return { success: false, message: "Device not found" };
    }

    // Check rate limiting (no more than 1 SMS per minute)
    const oneMinuteAgo = new Date(Date.now() - 60 * 1000);
    const updatedAt = device.updatedAt;
    if (updatedAt && updatedAt > oneMinuteAgo) {
      return {
        success: false,
        message: "Please wait before requesting another code",
      };
    }

    // Generate a 6-digit code
    const code = Math.floor(100000 + Math.random() * 900000).toString();

    // Store the code in database
    await db.insert(mfaVerificationCodes).values({
      userId,
      code,
      method: MFAMethod.SMS,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 minutes
      isUsed: false,
    });

    // Update last sent timestamp (using updatedAt as a proxy)
    await db
      .update(smsDevices)
      .set({
        updatedAt: new Date(),
      })
      .where(eq(smsDevices.id, deviceId));

    // Send the SMS
    // TODO: In a real implementation, you would use a proper SMS service
    await sendSMS(device.phoneNumber, `Your verification code is: ${code}`);

    logger.info(`SMS verification code sent to user ${userId}`);

    return { success: true, message: "Verification code sent" };
  } catch (error) {
    logger.error("Error sending SMS verification code", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      deviceId,
    });
    return { success: false, message: "Failed to send verification code" };
  }
}

/**
 * Verify SMS code and complete setup
 */
export async function verifyAndCompleteSMSSetup(
  userId: string,
  deviceId: string,
  code: string,
) {
  try {
    // Get the device
    const device = await db.query.smsDevices.findFirst({
      where: eq(smsDevices.id, deviceId),
    });

    if (!device || device.userId !== userId) {
      return { success: false, message: "Device not found" };
    }

    // Verify the code
    const isValid = await verifyCode(userId, code, "sms");

    if (!isValid.success) {
      return isValid;
    }

    // Mark the device as verified
    await db
      .update(smsDevices)
      .set({
        verified: true,
        updatedAt: new Date(),
      })
      .where(eq(smsDevices.id, deviceId));

    // Enable MFA for the user
    await enableMFA(userId, MFAMethod.SMS);

    return {
      success: true,
      message: "SMS verification completed successfully",
    };
  } catch (error) {
    logger.error("Error verifying SMS code", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      deviceId,
    });
    return { success: false, message: "Failed to verify SMS code" };
  }
}

/**
 * Verify a verification code
 */
export async function verifyCode(userId: string, code: string, method: string) {
  try {
    // Find the most recent valid code
    const verificationCode = await db.query.mfaVerificationCodes.findFirst({
      where: (fields) =>
        eq(fields.userId, userId) &&
        eq(fields.code, code) &&
        eq(fields.method, method) &&
        eq(fields.isUsed, false) &&
        gt(fields.expiresAt, new Date()),
      orderBy: (fields) => desc(fields.createdAt),
    });

    if (!verificationCode) {
      return { success: false, message: "Invalid or expired code" };
    }

    // Mark the code as used
    await db
      .update(mfaVerificationCodes)
      .set({ isUsed: true })
      .where(eq(mfaVerificationCodes.id, verificationCode.id));

    return { success: true, message: "Code verified successfully" };
  } catch (error) {
    logger.error("Error verifying code", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      method,
    });
    return { success: false, message: "Failed to verify code" };
  }
}

/**
 * Enable MFA for a user
 */
export async function enableMFA(
  userId: string,
  preferredMethod: string = MFAMethod.TOTP,
) {
  try {
    // Check if MFA settings exist
    const settings = await db.query.mfaSettings.findFirst({
      where: eq(mfaSettings.userId, userId),
    });

    // Generate backup codes
    const backupCodes = generateBackupCodes();

    if (settings) {
      // Update existing settings
      await db
        .update(mfaSettings)
        .set({
          enabled: true,
          preferredMethod,
          backupCodes,
          updatedAt: new Date(),
        })
        .where(eq(mfaSettings.id, settings.id));
    } else {
      // Create new settings
      await db.insert(mfaSettings).values({
        userId,
        enabled: true,
        preferredMethod,
        backupCodes,
      });
    }

    return { success: true, backupCodes };
  } catch (error) {
    logger.error("Error enabling MFA", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
    });
    return { success: false, message: "Failed to enable MFA" };
  }
}

/**
 * Disable MFA for a user
 */
export async function disableMFA(userId: string) {
  try {
    await db
      .update(mfaSettings)
      .set({
        enabled: false,
        updatedAt: new Date(),
      })
      .where(eq(mfaSettings.userId, userId));

    return { success: true, message: "MFA disabled successfully" };
  } catch (error) {
    logger.error("Error disabling MFA", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
    });
    return { success: false, message: "Failed to disable MFA" };
  }
}

/**
 * Check if MFA is enabled for a user
 */
export async function isMFAEnabled(userId: string): Promise<boolean> {
  try {
    const settings = await db.query.mfaSettings.findFirst({
      where: eq(mfaSettings.userId, userId),
      columns: {
        enabled: true,
      },
    });

    return settings?.enabled || false;
  } catch (error) {
    logger.error("Error checking MFA status", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
    });
    return false;
  }
}

/**
 * Get MFA settings for a user
 */
export async function getMFASettings(userId: string) {
  return db.query.mfaSettings.findFirst({
    where: eq(mfaSettings.userId, userId),
  });
}

/**
 * Get TOTP devices for a user
 */
export async function getTOTPDevices(userId: string) {
  return db.query.totpDevices.findMany({
    where: eq(totpDevices.userId, userId),
  });
}

/**
 * Get SMS devices for a user
 */
export async function getSMSDevices(userId: string) {
  return db.query.smsDevices.findMany({
    where: eq(smsDevices.userId, userId),
  });
}

/**
 * Get available MFA methods for a user
 */
export async function getAvailableMFAMethods(
  userId: string,
): Promise<string[]> {
  const methods: string[] = [];

  // Check TOTP devices
  const totpDeviceCount = await db.query.totpDevices
    .findMany({
      where: (fields) => eq(fields.userId, userId) && eq(fields.verified, true),
    })
    .then((devices) => devices.length);

  if (totpDeviceCount > 0) {
    methods.push(MFAMethod.TOTP);
  }

  // Check SMS devices
  const smsDeviceCount = await db.query.smsDevices
    .findMany({
      where: (fields) => eq(fields.userId, userId) && eq(fields.verified, true),
    })
    .then((devices) => devices.length);

  if (smsDeviceCount > 0) {
    methods.push(MFAMethod.SMS);
  }

  // Check if user has backup codes
  const settings = await getMFASettings(userId);
  if (
    settings?.backupCodes &&
    Array.isArray(settings.backupCodes) &&
    settings.backupCodes.length > 0
  ) {
    methods.push(MFAMethod.BACKUP);
  }

  // Check if user has WebAuthn credentials (if implemented)
  // ...

  return methods;
}

/**
 * Generate backup codes
 */
function generateBackupCodes(count: number = 10): string[] {
  const codes = [];
  for (let i = 0; i < count; i++) {
    // Generate a code like "XXXX-XXXX-XXXX" where X is alphanumeric
    const code = nanoid(12)
      .replace(/(.{4})/g, "$1-")
      .slice(0, 14);
    codes.push(code);
  }
  return codes;
}

/**
 * Verify a backup code
 */
export async function verifyBackupCode(userId: string, code: string) {
  try {
    // Get user's MFA settings
    const settings = await getMFASettings(userId);

    if (
      !settings ||
      !settings.backupCodes ||
      !Array.isArray(settings.backupCodes)
    ) {
      return { success: false, message: "No backup codes found" };
    }

    // Check if the code exists in the backup codes
    const normalizedCode = code.trim().toUpperCase();
    const index = settings.backupCodes.findIndex((c) => c === normalizedCode);

    if (index === -1) {
      return { success: false, message: "Invalid backup code" };
    }

    // Remove the used code
    const updatedCodes = [...settings.backupCodes];
    updatedCodes.splice(index, 1);

    // Update the backup codes
    await db
      .update(mfaSettings)
      .set({
        backupCodes: updatedCodes,
        updatedAt: new Date(),
      })
      .where(eq(mfaSettings.id, settings.id));

    return {
      success: true,
      message: "Backup code verified successfully",
      remainingCodes: updatedCodes.length,
    };
  } catch (error) {
    logger.error("Error verifying backup code", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
    });
    return { success: false, message: "Failed to verify backup code" };
  }
}

/**
 * Regenerate backup codes
 */
export async function regenerateBackupCodes(userId: string) {
  try {
    // Generate new backup codes
    const backupCodes = generateBackupCodes();

    // Update MFA settings
    await db
      .update(mfaSettings)
      .set({
        backupCodes,
        updatedAt: new Date(),
      })
      .where(eq(mfaSettings.userId, userId));

    return {
      success: true,
      backupCodes,
      message: "Backup codes regenerated successfully",
    };
  } catch (error) {
    logger.error("Error regenerating backup codes", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
    });
    return { success: false, message: "Failed to regenerate backup codes" };
  }
}

/**
 * Check if MFA is required for a user
 * This considers both user settings and risk-based authentication
 */
export async function isMFARequired(
  userId: string,
  ipAddress: string,
  userAgent: string,
  geoLocation?: { country?: string; region?: string; city?: string },
): Promise<{ required: boolean; riskBased: boolean; factors?: string[] }> {
  try {
    // Check user's MFA settings
    const settings = await db.query.mfaSettings.findFirst({
      where: eq(mfaSettings.userId, userId),
    });

    // If MFA is required by settings, return true
    if (settings?.required) {
      return { required: true, riskBased: false };
    }

    // Check if MFA is required based on risk assessment
    const { score, factors } = await calculateLoginRisk(
      userId,
      ipAddress,
      userAgent,
      geoLocation,
    );
    const needsVerification = requiresAdditionalVerification(score);

    return {
      required: needsVerification,
      riskBased: needsVerification,
      factors: needsVerification ? factors : undefined,
    };
  } catch (error) {
    logger.error("Error checking if MFA is required", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
    });

    // Default to requiring MFA if there's an error
    return { required: true, riskBased: true };
  }
}

/**
 * Get available MFA methods for a user
 */
export async function getAvailableMethods(userId: string): Promise<string[]> {
  try {
    const methods: string[] = [];

    // Check TOTP devices
    const totpDevice = await db.query.totpDevices.findFirst({
      where: and(
        eq(totpDevices.userId, userId),
        eq(totpDevices.verified, true),
      ),
    });

    if (totpDevice) {
      methods.push("totp");
    }

    // Check SMS devices
    const smsDevice = await db.query.smsDevices.findFirst({
      where: and(eq(smsDevices.userId, userId), eq(smsDevices.verified, true)),
    });

    if (smsDevice) {
      methods.push("sms");
    }

    // Check if recovery codes are available
    const user = await db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: {
        recoveryCodesCount: true,
      },
    });

    if (user && user.recoveryCodesCount && user.recoveryCodesCount > 0) {
      methods.push("recovery");
    }

    return methods;
  } catch (error) {
    logger.error("Error getting available MFA methods", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
    });

    return [];
  }
}

/**
 * Generate a device token for remembering trusted devices
 */
export async function generateRememberDeviceToken(
  userId: string,
): Promise<string> {
  const token = nanoid(32);

  try {
    // Get the expiration date
    const expiresAt = new Date();
    const rememberDays = env.MFA_REMEMBER_DEVICE_DAYS || 30;
    expiresAt.setDate(expiresAt.getDate() + rememberDays);

    // Store the token in the user's MFA settings
    await db
      .insert(mfaSettings)
      .values({
        userId,
        enabled: true,
        rememberDeviceToken: token,
        rememberDeviceExpires: expiresAt,
      })
      .onConflictDoUpdate({
        target: mfaSettings.userId,
        set: {
          rememberDeviceToken: token,
          rememberDeviceExpires: expiresAt,
        },
      });

    return token;
  } catch (error) {
    logger.error("Error generating remember device token", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
    });

    return "";
  }
}

/**
 * Verify a remember device token
 */
export async function verifyRememberDeviceToken(
  userId: string,
  token: string,
): Promise<boolean> {
  try {
    const settings = await db.query.mfaSettings.findFirst({
      where: eq(mfaSettings.userId, userId),
    });

    if (!settings) {
      return false;
    }

    // Check if token matches and is not expired
    const isValid =
      settings.rememberDeviceToken === token &&
      settings.rememberDeviceExpires !== null &&
      settings.rememberDeviceExpires > new Date();

    return isValid === true;
  } catch (error) {
    logger.error("Error verifying remember device token", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
    });

    return false;
  }
}

/**
 * Check if a device is remembered for a user
 */
export async function isDeviceRemembered(
  userId: string,
  deviceId: string,
): Promise<boolean> {
  try {
    const settings = await db.query.mfaSettings.findFirst({
      where: eq(mfaSettings.userId, userId),
    });

    if (!settings) {
      return false;
    }

    return (
      settings.rememberDeviceToken !== null &&
      settings.rememberDeviceExpires !== null &&
      settings.rememberDeviceExpires > new Date()
    );
  } catch (error) {
    logger.error("Error checking if device is remembered", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      deviceId,
    });
    return false;
  }
}

/**
 * Remember a device for a user
 */
export async function rememberDevice(
  userId: string,
  deviceId: string,
  clientIp: string,
  userAgent: string,
): Promise<void> {
  try {
    const token = await generateRememberDeviceToken(userId);

    // Update MFA settings with the remember device token
    await db
      .update(mfaSettings)
      .set({
        rememberDeviceToken: token,
        rememberDeviceExpires: new Date(
          Date.now() + env.MFA_REMEMBER_DEVICE_DAYS * 24 * 60 * 60 * 1000,
        ),
      })
      .where(eq(mfaSettings.userId, userId));

    logger.info("Device remembered for user", {
      userId,
      deviceId,
      clientIp,
      userAgent,
    });
  } catch (error) {
    logger.error("Error remembering device", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
      deviceId,
    });
  }
}

/**
 * Verify SMS code for MFA
 */
export async function verifySMS(
  userId: string,
  code: string,
): Promise<{ success: boolean; message: string }> {
  try {
    // Get the user's SMS devices
    const devices = await db.query.smsDevices.findMany({
      where: (fields) =>
        and(eq(fields.userId, userId), eq(fields.verified, true)),
    });

    if (devices.length === 0) {
      return { success: false, message: "No verified SMS devices found" };
    }

    // Check verification codes
    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);

    const verificationCode = await db.query.mfaVerificationCodes.findFirst({
      where: (fields) =>
        and(
          eq(fields.userId, userId),
          eq(fields.code, code),
          eq(fields.method, MFAMethod.SMS),
          gt(fields.expiresAt, now),
          gt(fields.createdAt, fiveMinutesAgo),
        ),
    });

    if (!verificationCode) {
      return { success: false, message: "Invalid or expired SMS code" };
    }

    // Mark the code as used
    await db
      .update(mfaVerificationCodes)
      .set({ isUsed: true })
      .where(eq(mfaVerificationCodes.id, verificationCode.id));

    return { success: true, message: "SMS verification successful" };
  } catch (error) {
    logger.error("Error verifying SMS code", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
    });
    return { success: false, message: "SMS verification failed" };
  }
}

/**
 * Verify email code for MFA
 */
export async function verifyEmail(
  userId: string,
  code: string,
): Promise<{ success: boolean; message: string }> {
  try {
    // Check verification codes
    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);

    const verificationCode = await db.query.mfaVerificationCodes.findFirst({
      where: (fields) =>
        and(
          eq(fields.userId, userId),
          eq(fields.code, code),
          eq(fields.method, MFAMethod.EMAIL),
          gt(fields.expiresAt, now),
          gt(fields.createdAt, fiveMinutesAgo),
        ),
    });

    if (!verificationCode) {
      return { success: false, message: "Invalid or expired email code" };
    }

    // Mark the code as used
    await db
      .update(mfaVerificationCodes)
      .set({ isUsed: true })
      .where(eq(mfaVerificationCodes.id, verificationCode.id));

    return { success: true, message: "Email verification successful" };
  } catch (error) {
    logger.error("Error verifying email code", {
      error: error instanceof Error ? error.message : "Unknown error",
      userId,
    });
    return { success: false, message: "Email verification failed" };
  }
}
