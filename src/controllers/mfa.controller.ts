import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { MFAService, MFAMethod } from '../services/mfa.service';
import { HTTPException } from 'hono/http-exception';
import { logger } from '../utils/observability';
import type { Context } from 'hono';

const mfaService = new MFAService();

// Schemas
const initTOTPSchema = z.object({
  deviceName: z.string().optional(),
});

const verifyTOTPSchema = z.object({
  deviceId: z.number(),
  token: z.string().length(6).regex(/^\d+$/),
});

const verifyTOTPLoginSchema = z.object({
  token: z.string().length(6).regex(/^\d+$/),
});

const verifyBackupCodeSchema = z.object({
  code: z.string(),
});

// SMS schemas
const initSMSSchema = z.object({
  phoneNumber: z.string().regex(/^\+[1-9]\d{1,14}$/, 'Phone number must be in international format (e.g., +12025550123)'),
});

const verifySMSSchema = z.object({
  deviceId: z.number(),
  code: z.string().length(6).regex(/^\d+$/),
});

const sendSMSCodeSchema = z.object({
  deviceId: z.number(),
});

// Response schemas
const TOTPInitResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    deviceId: z.number(),
    qrCode: z.string(),
    secret: z.string(),
  }).optional(),
  message: z.string().optional(),
});

const SMSInitResponseSchema = z.object({
  success: z.boolean(),
  deviceId: z.number().optional(),
  message: z.string(),
});

const TOTPVerifyResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

const MFAStatusResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    enabled: z.boolean(),
    preferredMethod: z.string().nullable(),
    methods: z.array(z.string()),
  }),
});

const BackupCodesResponseSchema = z.object({
  success: z.boolean(),
  backupCodes: z.array(z.string()).optional(),
  message: z.string().optional(),
});

// Routes
export const mfaRoutes = new OpenAPIHono()
  // Get MFA status
  .openapi(
    createRoute({
      method: 'get',
      path: '/status',
      tags: ['MFA'],
      summary: 'Get MFA status',
      description: 'Get MFA status for the current user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'MFA status',
          content: {
            'application/json': {
              schema: MFAStatusResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        
        const status = await mfaService.getUserMFAStatus(user.id);
        
        return c.json({
          success: true,
          data: status,
        });
      } catch (error) {
        logger.error('Error getting MFA status', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        throw new HTTPException(500, { message: 'Failed to get MFA status' });
      }
    }
  )
  
  // Initialize TOTP
  .openapi(
    createRoute({
      method: 'post',
      path: '/totp/init',
      tags: ['MFA'],
      summary: 'Initialize TOTP',
      description: 'Initialize TOTP for the current user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: initTOTPSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'TOTP initialized',
          content: {
            'application/json': {
              schema: TOTPInitResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        const { deviceName } = await c.req.json();
        
        const result = await mfaService.initTOTP(user.id, deviceName);
        
        return c.json({
          success: true,
          data: result,
        });
      } catch (error) {
        logger.error('Error initializing TOTP', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        throw new HTTPException(500, { message: 'Failed to initialize TOTP' });
      }
    }
  )
  
  // Verify TOTP
  .openapi(
    createRoute({
      method: 'post',
      path: '/totp/verify',
      tags: ['MFA'],
      summary: 'Verify TOTP',
      description: 'Verify TOTP for the current user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: verifyTOTPSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'TOTP verified',
          content: {
            'application/json': {
              schema: TOTPVerifyResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        const { deviceId, token } = await c.req.json();
        
        const verified = await mfaService.verifyTOTP(user.id, deviceId, token);
        
        if (!verified) {
          return c.json({
            success: false,
            message: 'Invalid token',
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
  )
  
  // Initialize SMS
  .openapi(
    createRoute({
      method: 'post',
      path: '/sms/init',
      tags: ['MFA'],
      summary: 'Initialize SMS',
      description: 'Initialize SMS for the current user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: initSMSSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'SMS initialized',
          content: {
            'application/json': {
              schema: SMSInitResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        const { phoneNumber } = await c.req.json();
        
        const result = await mfaService.initSMS(user.id, phoneNumber);
        
        return c.json({
          success: true,
          deviceId: result.deviceId,
          message: 'SMS verification code sent',
        });
      } catch (error) {
        logger.error('Error initializing SMS', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        throw new HTTPException(500, { message: 'Failed to initialize SMS' });
      }
    }
  )
  
  // Verify SMS
  .openapi(
    createRoute({
      method: 'post',
      path: '/sms/verify',
      tags: ['MFA'],
      summary: 'Verify SMS',
      description: 'Verify SMS for the current user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: verifySMSSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'SMS verified',
          content: {
            'application/json': {
              schema: TOTPVerifyResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        const { deviceId, code } = await c.req.json();
        
        const verified = await mfaService.verifySMS(user.id, deviceId, code);
        
        if (!verified) {
          return c.json({
            success: false,
            message: 'Invalid code',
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
  )
  
  // Send SMS code
  .openapi(
    createRoute({
      method: 'post',
      path: '/sms/send',
      tags: ['MFA'],
      summary: 'Send SMS code',
      description: 'Send SMS code to the current user',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: sendSMSCodeSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'SMS code sent',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        const { deviceId } = await c.req.json();
        
        await mfaService.sendSMSCode(user.id, deviceId);
        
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
  )
  
  // Generate backup codes
  .openapi(
    createRoute({
      method: 'post',
      path: '/backup-codes/generate',
      tags: ['MFA'],
      summary: 'Generate backup codes',
      description: 'Generate backup codes for the current user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Backup codes generated',
          content: {
            'application/json': {
              schema: BackupCodesResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        
        const backupCodes = await mfaService.generateBackupCodes(user.id);
        
        return c.json({
          success: true,
          backupCodes,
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
  )
  
  // List backup codes
  .openapi(
    createRoute({
      method: 'get',
      path: '/backup-codes',
      tags: ['MFA'],
      summary: 'List backup codes',
      description: 'List backup codes for the current user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Backup codes',
          content: {
            'application/json': {
              schema: BackupCodesResponseSchema,
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        
        const backupCodes = await mfaService.getBackupCodes(user.id);
        
        return c.json({
          success: true,
          backupCodes,
        });
      } catch (error) {
        logger.error('Error listing backup codes', {
          error: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
        });
        
        throw new HTTPException(500, { message: 'Failed to list backup codes' });
      }
    }
  )
  
  // Disable MFA
  .openapi(
    createRoute({
      method: 'delete',
      path: '/',
      tags: ['MFA'],
      summary: 'Disable MFA',
      description: 'Disable MFA for the current user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'MFA disabled',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
      },
    }),
    async (c: Context) => {
      try {
        const user = c.get('user');
        
        await mfaService.disableMFA(user.id);
        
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
  );
