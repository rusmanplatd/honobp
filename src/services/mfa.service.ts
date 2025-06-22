import { db } from '../db';
import { mfaSettings, totpDevices, smsDevices, mfaVerificationCodes, users } from '../db/schema';
import { eq, and, lt, gt } from 'drizzle-orm';
import { authenticator } from 'otplib';
import * as qrcode from 'qrcode';
import crypto from 'crypto';
import { env } from '../config/env';
import { logger } from '../utils/observability';
import { nanoid } from 'nanoid';
import { sendSMS } from '../utils/sms';
import { calculateLoginRisk, requiresAdditionalVerification } from '../utils/loginRisk';

// Supported MFA methods
export enum MFAMethod {
  TOTP = 'totp',
  SMS = 'sms',
  EMAIL = 'email',
  BACKUP = 'backup',
  WEBAUTHN = 'webauthn'
}

export class MFAService {
  /**
   * Initialize TOTP setup for a user
   */
  async initializeTOTP(userId: number, deviceName: string = 'Default Device') {
    // Generate a secret
    const secret = authenticator.generateSecret();
    
    // Save the unverified TOTP device
    const [device] = await db.insert(totpDevices)
      .values({
        userId,
        secret,
        name: deviceName,
        isVerified: false,
      })
      .returning();
    
    return device;
  }

  /**
   * Verify TOTP token and complete setup
   */
  async verifyAndCompleteTOTPSetup(userId: number, deviceId: number, token: string) {
    // Get the device
    const device = await db.query.totpDevices.findFirst({
      where: eq(totpDevices.id, deviceId),
    });
    
    if (!device || device.userId !== userId) {
      return { success: false, message: 'Device not found' };
    }
    
    // Verify the token
    const isValid = authenticator.verify({
      token,
      secret: device.secret,
    });
    
    if (!isValid) {
      return { success: false, message: 'Invalid token' };
    }
    
    // Mark the device as verified
    await db.update(totpDevices)
      .set({ isVerified: true })
      .where(eq(totpDevices.id, deviceId));
    
    // Enable MFA for the user
    await this.enableMFA(userId, MFAMethod.TOTP);
    
    return { success: true, message: 'TOTP setup completed successfully' };
  }

  /**
   * Verify TOTP token for authentication
   */
  async verifyTOTP(userId: number, token: string) {
    // Get the user's verified TOTP devices
    const devices = await db.query.totpDevices.findMany({
      where: (fields) => eq(fields.userId, userId) && eq(fields.isVerified, true),
    });
    
    if (devices.length === 0) {
      return { success: false, message: 'No verified TOTP devices found' };
    }
    
    // Try to verify with any of the user's devices
    for (const device of devices) {
      const isValid = authenticator.verify({
        token,
        secret: device.secret,
      });
      
      if (isValid) {
        return { success: true, message: 'TOTP verification successful' };
      }
    }
    
    return { success: false, message: 'Invalid token' };
  }

  /**
   * Generate QR code for TOTP setup
   */
  async generateTOTPQRCode(userId: number, deviceId: number, email: string) {
    // Get the device
    const device = await db.query.totpDevices.findFirst({
      where: eq(totpDevices.id, deviceId),
    });
    
    if (!device || device.userId !== userId) {
      return { success: false, message: 'Device not found' };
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
      logger.error('Error generating QR code', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
        deviceId
      });
      return { success: false, message: 'Failed to generate QR code' };
    }
  }

  /**
   * Initialize SMS-based MFA for a user
   */
  async initializeSMS(userId: number, phoneNumber: string) {
    try {
      // Validate phone number (basic validation)
      if (!phoneNumber.match(/^\+[1-9]\d{1,14}$/)) {
        return { success: false, message: 'Invalid phone number format. Use international format (e.g., +12025550123)' };
      }
      
      // Check if phone number is already registered
      const existingDevice = await db.query.smsDevices.findFirst({
        where: eq(smsDevices.phoneNumber, phoneNumber),
      });
      
      if (existingDevice && existingDevice.userId !== userId) {
        return { success: false, message: 'Phone number is already registered by another user' };
      }
      
      // Create or update SMS device
      if (existingDevice) {
        await db.update(smsDevices)
          .set({
            isVerified: false,
            updatedAt: new Date(),
          })
          .where(eq(smsDevices.id, existingDevice.id));
          
        return { 
          success: true, 
          deviceId: existingDevice.id,
          message: 'SMS verification code sent' 
        };
      }
      
      // Create new device
      const [device] = await db.insert(smsDevices)
        .values({
          userId,
          phoneNumber,
          isVerified: false,
        })
        .returning();
      
      // Generate and send verification code
      await this.sendSMSVerificationCode(userId, device.id);
      
      return { 
        success: true, 
        deviceId: device.id,
        message: 'SMS verification code sent' 
      };
    } catch (error) {
      logger.error('Error initializing SMS MFA', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
        phoneNumber: phoneNumber.substring(0, 6) + '****' // Log partial number for privacy
      });
      return { success: false, message: 'Failed to initialize SMS authentication' };
    }
  }
  
  /**
   * Send SMS verification code
   */
  async sendSMSVerificationCode(userId: number, deviceId: number) {
    try {
      // Get the device
      const device = await db.query.smsDevices.findFirst({
        where: eq(smsDevices.id, deviceId),
      });
      
      if (!device || device.userId !== userId) {
        return { success: false, message: 'Device not found' };
      }
      
      // Check rate limiting (no more than 1 SMS per minute)
      if (device.lastSentAt) {
        const oneMinuteAgo = new Date(Date.now() - 60 * 1000);
        if (device.lastSentAt > oneMinuteAgo) {
          return { success: false, message: 'Please wait before requesting another code' };
        }
      }
      
      // Generate a 6-digit code
      const code = Math.floor(100000 + Math.random() * 900000).toString();
      
      // Store the code
      await db.insert(mfaVerificationCodes)
        .values({
          userId,
          code,
          method: MFAMethod.SMS,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 minutes expiry
        });
      
      // Update last sent timestamp
      await db.update(smsDevices)
        .set({
          lastSentAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(smsDevices.id, deviceId));
      
      // In a real implementation, you would send the SMS here
      // For now, we'll just log it (in production, use a proper SMS service)
      logger.info(`[DEMO] SMS verification code for user ${userId}: ${code}`);
      
      return { success: true, message: 'Verification code sent' };
    } catch (error) {
      logger.error('Error sending SMS verification code', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
        deviceId
      });
      return { success: false, message: 'Failed to send verification code' };
    }
  }
  
  /**
   * Verify SMS code and complete setup
   */
  async verifyAndCompleteSMSSetup(userId: number, deviceId: number, code: string) {
    try {
      // Get the device
      const device = await db.query.smsDevices.findFirst({
        where: eq(smsDevices.id, deviceId),
      });
      
      if (!device || device.userId !== userId) {
        return { success: false, message: 'Device not found' };
      }
      
      // Verify the code
      const verificationResult = await this.verifyCode(userId, code, MFAMethod.SMS);
      
      if (!verificationResult.success) {
        return verificationResult;
      }
      
      // Mark the device as verified
      await db.update(smsDevices)
        .set({
          isVerified: true,
          updatedAt: new Date(),
        })
        .where(eq(smsDevices.id, deviceId));
      
      // Enable MFA for the user
      await this.enableMFA(userId, MFAMethod.SMS);
      
      return { success: true, message: 'SMS verification completed successfully' };
    } catch (error) {
      logger.error('Error verifying SMS code', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
        deviceId
      });
      return { success: false, message: 'Failed to verify SMS code' };
    }
  }
  
  /**
   * Verify a code for any method (SMS, Email, etc.)
   */
  async verifyCode(userId: number, code: string, method: MFAMethod) {
    try {
      // Find the most recent unused code for this user and method
      const verificationCode = await db.query.mfaVerificationCodes.findFirst({
        where: (fields) => 
          and(
            eq(fields.userId, userId),
            eq(fields.method, method),
            eq(fields.isUsed, false),
            eq(fields.code, code),
            gt(fields.expiresAt, new Date())
          ),
        orderBy: (fields) => fields.createdAt,
      });
      
      if (!verificationCode) {
        return { success: false, message: 'Invalid or expired verification code' };
      }
      
      // Mark the code as used
      await db.update(mfaVerificationCodes)
        .set({ isUsed: true })
        .where(eq(mfaVerificationCodes.id, verificationCode.id));
      
      return { success: true, message: 'Code verified successfully' };
    } catch (error) {
      logger.error('Error verifying code', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
        method
      });
      return { success: false, message: 'Failed to verify code' };
    }
  }

  /**
   * Enable MFA for a user
   */
  async enableMFA(userId: number, preferredMethod: MFAMethod = MFAMethod.TOTP) {
    // Check if MFA settings already exist
    const existingSettings = await db.query.mfaSettings.findFirst({
      where: eq(mfaSettings.userId, userId),
    });
    
    if (existingSettings) {
      // Update existing settings
      await db.update(mfaSettings)
        .set({
          enabled: true,
          preferredMethod,
          updatedAt: new Date(),
        })
        .where(eq(mfaSettings.id, existingSettings.id));
    } else {
      // Create new settings
      await db.insert(mfaSettings)
        .values({
          userId,
          enabled: true,
          preferredMethod,
          backupCodes: this.generateBackupCodes(),
        });
    }
    
    return { success: true, message: 'MFA enabled successfully' };
  }

  /**
   * Disable MFA for a user
   */
  async disableMFA(userId: number) {
    // Update MFA settings
    await db.update(mfaSettings)
      .set({
        enabled: false,
        updatedAt: new Date(),
      })
      .where(eq(mfaSettings.userId, userId));
    
    return { success: true, message: 'MFA disabled successfully' };
  }

  /**
   * Check if MFA is enabled for a user
   */
  async isMFAEnabled(userId: number): Promise<boolean> {
    try {
      const settings = await db.query.mfaSettings.findFirst({
        where: eq(mfaSettings.userId, userId),
      });
      
      return settings?.enabled || false;
    } catch (error) {
      logger.error('Error checking MFA status', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      return false;
    }
  }

  /**
   * Get MFA settings for a user
   */
  async getMFASettings(userId: number) {
    return await db.query.mfaSettings.findFirst({
      where: eq(mfaSettings.userId, userId),
    });
  }

  /**
   * Get TOTP devices for a user
   */
  async getTOTPDevices(userId: number) {
    return await db.query.totpDevices.findMany({
      where: eq(totpDevices.userId, userId),
    });
  }
  
  /**
   * Get SMS devices for a user
   */
  async getSMSDevices(userId: number) {
    return await db.query.smsDevices.findMany({
      where: eq(smsDevices.userId, userId),
    });
  }
  
  /**
   * Get available MFA methods for a user
   */
  async getAvailableMFAMethods(userId: number): Promise<MFAMethod[]> {
    const methods: MFAMethod[] = [];
    
    // Check for TOTP devices
    const totpDevices = await this.getTOTPDevices(userId);
    if (totpDevices.some(device => device.isVerified)) {
      methods.push(MFAMethod.TOTP);
    }
    
    // Check for SMS devices
    const smsDevices = await this.getSMSDevices(userId);
    if (smsDevices.some(device => device.isVerified)) {
      methods.push(MFAMethod.SMS);
    }
    
    // Check for WebAuthn devices
    // This would be implemented when WebAuthn service is integrated
    
    // Check for backup codes
    const settings = await this.getMFASettings(userId);
    if (settings?.backupCodes && (settings.backupCodes as string[]).length > 0) {
      methods.push(MFAMethod.BACKUP);
    }
    
    return methods;
  }

  /**
   * Generate backup codes
   */
  private generateBackupCodes(count: number = 10): string[] {
    const codes = [];
    for (let i = 0; i < count; i++) {
      const code = crypto.randomBytes(4).toString('hex');
      codes.push(code);
    }
    return codes;
  }

  /**
   * Verify backup code
   */
  async verifyBackupCode(userId: number, code: string) {
    // Get MFA settings
    const settings = await db.query.mfaSettings.findFirst({
      where: eq(mfaSettings.userId, userId),
    });
    
    if (!settings || !settings.backupCodes) {
      return { success: false, message: 'No backup codes found' };
    }
    
    // Check if the code exists in backup codes
    const backupCodes = settings.backupCodes as string[];
    const codeIndex = backupCodes.indexOf(code);
    
    if (codeIndex === -1) {
      return { success: false, message: 'Invalid backup code' };
    }
    
    // Remove the used code
    backupCodes.splice(codeIndex, 1);
    
    // Update the backup codes
    await db.update(mfaSettings)
      .set({
        backupCodes,
        updatedAt: new Date(),
      })
      .where(eq(mfaSettings.id, settings.id));
    
    return { success: true, message: 'Backup code verified successfully' };
  }

  /**
   * Regenerate backup codes
   */
  async regenerateBackupCodes(userId: number) {
    // Generate new backup codes
    const backupCodes = this.generateBackupCodes();
    
    // Update MFA settings
    await db.update(mfaSettings)
      .set({
        backupCodes,
        updatedAt: new Date(),
      })
      .where(eq(mfaSettings.userId, userId));
    
    return { success: true, backupCodes, message: 'Backup codes regenerated successfully' };
  }

  /**
   * Check if MFA is required for a user
   * This considers both user settings and risk-based authentication
   */
  async isMFARequired(
    userId: number,
    ipAddress: string,
    userAgent: string,
    geoLocation?: { country?: string; region?: string; city?: string }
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
      const { score, factors } = await calculateLoginRisk(userId, ipAddress, userAgent, geoLocation);
      const needsVerification = requiresAdditionalVerification(score);
      
      return { 
        required: needsVerification, 
        riskBased: needsVerification,
        factors: needsVerification ? factors : undefined
      };
    } catch (error) {
      logger.error('Error checking if MFA is required', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      // Default to requiring MFA if there's an error
      return { required: true, riskBased: true };
    }
  }
  
  /**
   * Get available MFA methods for a user
   */
  async getAvailableMethods(userId: number): Promise<string[]> {
    try {
      const methods: string[] = [];
      
      // Check TOTP devices
      const totpDevice = await db.query.totpDevices.findFirst({
        where: and(
          eq(totpDevices.userId, userId),
          eq(totpDevices.verified, true)
        ),
      });
      
      if (totpDevice) {
        methods.push('totp');
      }
      
      // Check SMS devices
      const smsDevice = await db.query.smsDevices.findFirst({
        where: and(
          eq(smsDevices.userId, userId),
          eq(smsDevices.verified, true)
        ),
      });
      
      if (smsDevice) {
        methods.push('sms');
      }
      
      // Check if recovery codes are available
      const user = await db.query.users.findFirst({
        where: eq(users.id, userId),
        columns: {
          recoveryCodesCount: true,
        },
      });
      
      if (user && user.recoveryCodesCount && user.recoveryCodesCount > 0) {
        methods.push('recovery');
      }
      
      return methods;
    } catch (error) {
      logger.error('Error getting available MFA methods', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      return [];
    }
  }
  
  /**
   * Generate a device token for remembering trusted devices
   */
  async generateRememberDeviceToken(userId: number): Promise<string> {
    const token = nanoid(32);
    
    try {
      // Get the expiration date
      const expiresAt = new Date();
      const rememberDays = parseInt(env.MFA_REMEMBER_DEVICE_DAYS) || 30;
      expiresAt.setDate(expiresAt.getDate() + rememberDays);
      
      // Store the token in the user's MFA settings
      await db.insert(mfaSettings)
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
      logger.error('Error generating remember device token', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      return '';
    }
  }
  
  /**
   * Verify a remember device token
   */
  async verifyRememberDeviceToken(userId: number, token: string): Promise<boolean> {
    try {
      const settings = await db.query.mfaSettings.findFirst({
        where: eq(mfaSettings.userId, userId),
      });
      
      if (!settings) {
        return false;
      }
      
      // Check if token matches and is not expired
      const isValid = settings.rememberDeviceToken === token && 
                      settings.rememberDeviceExpires &&
                      settings.rememberDeviceExpires > new Date();
      
      return isValid;
    } catch (error) {
      logger.error('Error verifying remember device token', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      
      return false;
    }
  }
} 