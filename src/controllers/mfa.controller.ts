import { z } from 'zod';
import * as mfaService from '../services/mfa.service';
import { HTTPException } from 'hono/http-exception';
import { logger } from '../utils/observability';
import type { Context } from 'hono';

// Schemas
export const initTOTPSchema = z.object({
  deviceName: z.string().optional(),
});

export const verifyTOTPSchema = z.object({
  deviceId: z.number(),
  token: z.string().length(6).regex(/^\d+$/),
});

export const verifyTOTPLoginSchema = z.object({
  token: z.string().length(6).regex(/^\d+$/),
});

export const verifyBackupCodeSchema = z.object({
  code: z.string(),
});

// SMS schemas
export const initSMSSchema = z.object({
  phoneNumber: z.string().regex(/^\+[1-9]\d{1,14}$/, 'Phone number must be in international format (e.g., +12025550123)'),
});

export const verifySMSSchema = z.object({
  deviceId: z.number(),
  code: z.string().length(6).regex(/^\d+$/),
});

export const sendSMSCodeSchema = z.object({
  deviceId: z.number(),
});

// Response schemas
export const TOTPInitResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    deviceId: z.number(),
    qrCode: z.string(),
    secret: z.string(),
  }).optional(),
  message: z.string().optional(),
});

export const SMSInitResponseSchema = z.object({
  success: z.boolean(),
  deviceId: z.number().optional(),
  message: z.string(),
});

export const TOTPVerifyResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

export const MFAStatusResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    enabled: z.boolean(),
    preferredMethod: z.string().nullable(),
    methods: z.array(z.string()),
  }),
});

export const BackupCodesResponseSchema = z.object({
  success: z.boolean(),
  backupCodes: z.array(z.string()).optional(),
  message: z.string().optional(),
});

export const GenericSuccessResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Controller functions
export async function getMFAStatus(c: Context) {
  try {
    const user = c.get('user');
    
    const enabled = await mfaService.isMFAEnabled(user.id);
    const settings = await mfaService.getMFASettings(user.id);
    const methods = await mfaService.getAvailableMethods(user.id);
    
    return c.json({
      success: true,
      data: {
        enabled,
        preferredMethod: settings?.preferredMethod || null,
        methods,
      },
    });
  } catch (error) {
    logger.error('Error getting MFA status', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to get MFA status' });
  }
}

export async function initializeTOTP(c: Context) {
  try {
    const user = c.get('user');
    const { deviceName } = await c.req.json();
    
    // Initialize TOTP setup
    const device = await mfaService.initializeTOTP(user.id, deviceName);
    
    if (!device) {
      throw new Error('Failed to initialize TOTP device');
    }
    
    // Generate QR code
    const email = user.email || `user-${user.id}@example.com`;
    const qrCodeResult = await mfaService.generateTOTPQRCode(user.id, device.id, email);
    
    if (!qrCodeResult.success) {
      throw new Error(qrCodeResult.message || 'Failed to generate QR code');
    }
    
    return c.json({
      success: true,
      data: {
        deviceId: device.id,
        qrCode: qrCodeResult.qrCode || '',
        secret: qrCodeResult.secret || '',
      },
    });
  } catch (error) {
    logger.error('Error initializing TOTP', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to initialize TOTP' });
  }
}

export async function verifyTOTP(c: Context) {
  try {
    const user = c.get('user');
    const { deviceId, token } = await c.req.json();
    
    const result = await mfaService.verifyAndCompleteTOTPSetup(user.id, deviceId, token);
    
    if (!result.success) {
      return c.json({
        success: false,
        message: result.message || 'Invalid token',
      }, 400);
    }
    
    return c.json({
      success: true,
      message: 'TOTP verified successfully',
    });
  } catch (error) {
    logger.error('Error verifying TOTP', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to verify TOTP' });
  }
}

export async function initializeSMS(c: Context) {
  try {
    const user = c.get('user');
    const { phoneNumber } = await c.req.json();
    
    const result = await mfaService.initializeSMS(user.id, phoneNumber);
    
    if (!result.success) {
      return c.json({
        success: false,
        message: result.message || 'Failed to initialize SMS',
      }, 400);
    }
    
    return c.json({
      success: true,
      deviceId: result.deviceId,
      message: result.message || 'SMS verification code sent',
    });
  } catch (error) {
    logger.error('Error initializing SMS', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to initialize SMS' });
  }
}

export async function verifySMS(c: Context) {
  try {
    const user = c.get('user');
    const { deviceId, code } = await c.req.json();
    
    const result = await mfaService.verifyAndCompleteSMSSetup(user.id, deviceId, code);
    
    if (!result.success) {
      return c.json({
        success: false,
        message: result.message || 'Invalid code',
      }, 400);
    }
    
    return c.json({
      success: true,
      message: 'SMS verified successfully',
    });
  } catch (error) {
    logger.error('Error verifying SMS', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to verify SMS' });
  }
}

export async function sendSMSCode(c: Context) {
  try {
    const user = c.get('user');
    const { deviceId } = await c.req.json();
    
    const result = await mfaService.sendSMSVerificationCode(user.id, deviceId);
    
    if (!result.success) {
      return c.json({
        success: false,
        message: result.message || 'Failed to send SMS code',
      }, 400);
    }
    
    return c.json({
      success: true,
      message: 'SMS code sent',
    });
  } catch (error) {
    logger.error('Error sending SMS code', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to send SMS code' });
  }
}

export async function generateBackupCodes(c: Context) {
  try {
    const user = c.get('user');
    
    const result = await mfaService.regenerateBackupCodes(user.id);
    
    if (!result.success) {
      return c.json({
        success: false,
        message: result.message || 'Failed to generate backup codes',
      }, 500);
    }
    
    return c.json({
      success: true,
      backupCodes: result.backupCodes,
      message: 'Backup codes generated successfully',
    });
  } catch (error) {
    logger.error('Error generating backup codes', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to generate backup codes' });
  }
}

export async function getBackupCodes(c: Context) {
  try {
    const user = c.get('user');
    
    const settings = await mfaService.getMFASettings(user.id);
    
    if (!settings || !settings.backupCodes) {
      return c.json({
        success: false,
        message: 'No backup codes found',
      }, 404);
    }
    
    return c.json({
      success: true,
      backupCodes: settings.backupCodes,
    });
  } catch (error) {
    logger.error('Error getting backup codes', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to get backup codes' });
  }
}

export async function verifyBackupCode(c: Context) {
  try {
    const user = c.get('user');
    const { code } = await c.req.json();
    
    const result = await mfaService.verifyBackupCode(user.id, code);
    
    if (!result.success) {
      return c.json({
        success: false,
        message: result.message || 'Invalid backup code',
      }, 400);
    }
    
    return c.json({
      success: true,
      message: 'Backup code verified successfully',
      remainingCodes: result.remainingCodes,
    });
  } catch (error) {
    logger.error('Error verifying backup code', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to verify backup code' });
  }
}

export async function disableMFA(c: Context) {
  try {
    const user = c.get('user');
    
    const result = await mfaService.disableMFA(user.id);
    
    if (!result.success) {
      return c.json({
        success: false,
        message: result.message || 'Failed to disable MFA',
      }, 500);
    }
    
    return c.json({
      success: true,
      message: 'MFA disabled successfully',
    });
  } catch (error) {
    logger.error('Error disabling MFA', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    
    throw new HTTPException(500, { message: 'Failed to disable MFA' });
  }
}
