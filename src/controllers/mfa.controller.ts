import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { MFAService, MFAMethod } from '../services/mfa.service';
import { HTTPException } from 'hono/http-exception';
import { logger } from '../utils/observability';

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
      description: 'Get the MFA status for the current user',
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
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const settings = await mfaService.getMFASettings(user.id);
        
        // Get available methods
        const methods = await mfaService.getAvailableMFAMethods(user.id);
        
        return c.json({
          success: true,
          data: {
            enabled: settings?.enabled || false,
            preferredMethod: settings?.preferredMethod || null,
            methods,
          },
        });
      } catch (error) {
        logger.error('Error getting MFA status', {
          error: error instanceof Error ? error.message : 'Unknown error',
          userId: c.get('user')?.id
        });
        throw new HTTPException(500, { message: 'Failed to get MFA status' });
      }
    }
  )
  
  // Initialize TOTP setup
  .openapi(
    createRoute({
      method: 'post',
      path: '/totp/initialize',
      tags: ['MFA'],
      summary: 'Initialize TOTP setup',
      description: 'Start the TOTP setup process',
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
          description: 'TOTP initialization successful',
          content: {
            'application/json': {
              schema: TOTPInitResponseSchema,
            },
          },
        },
        400: {
          description: 'Bad request',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const body = await c.req.json();
        
        // Validate request
        const validation = initTOTPSchema.safeParse(body);
        if (!validation.success) {
          return c.json({
            success: false,
            message: 'Invalid request',
          }, 400);
        }
        
        // Initialize TOTP
        const device = await mfaService.initializeTOTP(
          user.id,
          validation.data.deviceName || 'Default Device'
        );
        
        // Generate QR code
        const qrResult = await mfaService.generateTOTPQRCode(
          user.id,
          device.id,
          user.email
        );
        
        if (!qrResult.success) {
          return c.json({
            success: false,
            message: qrResult.message,
          }, 500);
        }
        
        return c.json({
          success: true,
          data: {
            deviceId: device.id,
            qrCode: qrResult.qrCode,
            secret: qrResult.secret,
          },
        });
      } catch (error) {
        logger.error('Error initializing TOTP', {
          error: error instanceof Error ? error.message : 'Unknown error',
          userId: c.get('user')?.id
        });
        throw new HTTPException(500, { message: 'Failed to initialize TOTP' });
      }
    }
  )
  
  // Initialize SMS-based MFA
  .openapi(
    createRoute({
      method: 'post',
      path: '/sms/initialize',
      tags: ['MFA'],
      summary: 'Initialize SMS-based MFA',
      description: 'Start the SMS-based MFA setup process',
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
          description: 'SMS initialization successful',
          content: {
            'application/json': {
              schema: SMSInitResponseSchema,
            },
          },
        },
        400: {
          description: 'Bad request',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const body = await c.req.json();
        
        // Validate request
        const validation = initSMSSchema.safeParse(body);
        if (!validation.success) {
          return c.json({
            success: false,
            message: 'Invalid phone number format',
          }, 400);
        }
        
        // Initialize SMS
        const result = await mfaService.initializeSMS(
          user.id,
          validation.data.phoneNumber
        );
        
        return c.json(result, result.success ? 200 : 400);
      } catch (error) {
        logger.error('Error initializing SMS MFA', {
          error: error instanceof Error ? error.message : 'Unknown error',
          userId: c.get('user')?.id
        });
        throw new HTTPException(500, { message: 'Failed to initialize SMS authentication' });
      }
    }
  )
  
  // Verify and complete TOTP setup
  .openapi(
    createRoute({
      method: 'post',
      path: '/totp/verify',
      tags: ['MFA'],
      summary: 'Verify TOTP setup',
      description: 'Verify and complete the TOTP setup process',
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
          description: 'TOTP verification successful',
          content: {
            'application/json': {
              schema: TOTPVerifyResponseSchema,
            },
          },
        },
        400: {
          description: 'Bad request',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const body = await c.req.json();
        
        // Validate request
        const validation = verifyTOTPSchema.safeParse(body);
        if (!validation.success) {
          return c.json({
            success: false,
            message: 'Invalid request',
          }, 400);
        }
        
        // Verify TOTP
        const result = await mfaService.verifyAndCompleteTOTPSetup(
          user.id,
          validation.data.deviceId,
          validation.data.token
        );
        
        return c.json(result, result.success ? 200 : 400);
      } catch (error) {
        logger.error('Error verifying TOTP', {
          error: error instanceof Error ? error.message : 'Unknown error',
          userId: c.get('user')?.id
        });
        throw new HTTPException(500, { message: 'Failed to verify TOTP' });
      }
    }
  )
  
  // Verify TOTP for login
  .openapi(
    createRoute({
      method: 'post',
      path: '/totp/login',
      tags: ['MFA'],
      summary: 'Verify TOTP for login',
      description: 'Verify TOTP token during login process',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: verifyTOTPLoginSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'TOTP verification successful',
          content: {
            'application/json': {
              schema: TOTPVerifyResponseSchema,
            },
          },
        },
        400: {
          description: 'Bad request',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const body = await c.req.json();
        
        // Validate request
        const validation = verifyTOTPLoginSchema.safeParse(body);
        if (!validation.success) {
          return c.json({
            success: false,
            message: 'Invalid request',
          }, 400);
        }
        
        // Verify TOTP
        const result = await mfaService.verifyTOTP(
          user.id,
          validation.data.token
        );
        
        return c.json(result, result.success ? 200 : 400);
      } catch (error) {
        logger.error('Error verifying TOTP for login', {
          error: error instanceof Error ? error.message : 'Unknown error',
          userId: c.get('user')?.id
        });
        throw new HTTPException(500, { message: 'Failed to verify TOTP' });
      }
    }
  )
  
  // Send SMS verification code
  .openapi(
    createRoute({
      method: 'post',
      path: '/sms/send-code',
      tags: ['MFA'],
      summary: 'Send SMS verification code',
      description: 'Send a verification code to the registered phone number',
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
          description: 'Code sent successfully',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        400: {
          description: 'Bad request',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const body = await c.req.json();
        
        // Validate request
        const validation = sendSMSCodeSchema.safeParse(body);
        if (!validation.success) {
          return c.json({
            success: false,
            message: 'Invalid request',
          }, 400);
        }
        
        // Send verification code
        const result = await mfaService.sendSMSVerificationCode(
          user.id,
          validation.data.deviceId
        );
        
        return c.json(result, result.success ? 200 : 400);
      } catch (error) {
        logger.error('Error sending SMS verification code', {
          error: error instanceof Error ? error.message : 'Unknown error',
          userId: c.get('user')?.id
        });
        throw new HTTPException(500, { message: 'Failed to send verification code' });
      }
    }
  )
  
  // Verify and complete SMS setup
  .openapi(
    createRoute({
      method: 'post',
      path: '/sms/verify',
      tags: ['MFA'],
      summary: 'Verify SMS setup',
      description: 'Verify and complete the SMS-based MFA setup process',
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
          description: 'SMS verification successful',
          content: {
            'application/json': {
              schema: z.object({
                success: z.boolean(),
                message: z.string(),
              }),
            },
          },
        },
        400: {
          description: 'Bad request',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const body = await c.req.json();
        
        // Validate request
        const validation = verifySMSSchema.safeParse(body);
        if (!validation.success) {
          return c.json({
            success: false,
            message: 'Invalid request',
          }, 400);
        }
        
        // Verify SMS code
        const result = await mfaService.verifyAndCompleteSMSSetup(
          user.id,
          validation.data.deviceId,
          validation.data.code
        );
        
        return c.json(result, result.success ? 200 : 400);
      } catch (error) {
        logger.error('Error verifying SMS code', {
          error: error instanceof Error ? error.message : 'Unknown error',
          userId: c.get('user')?.id
        });
        throw new HTTPException(500, { message: 'Failed to verify SMS code' });
      }
    }
  )
  
  // Disable MFA
  .openapi(
    createRoute({
      method: 'post',
      path: '/disable',
      tags: ['MFA'],
      summary: 'Disable MFA',
      description: 'Disable MFA for the current user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'MFA disabled successfully',
          content: {
            'application/json': {
              schema: TOTPVerifyResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const result = await mfaService.disableMFA(user.id);
        
        return c.json(result);
      } catch (error) {
        console.error('Error disabling MFA:', error);
        throw new HTTPException(500, { message: 'Failed to disable MFA' });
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
      description: 'Generate new backup codes for the current user',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Backup codes generated successfully',
          content: {
            'application/json': {
              schema: BackupCodesResponseSchema,
            },
          },
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const result = await mfaService.regenerateBackupCodes(user.id);
        
        return c.json(result);
      } catch (error) {
        console.error('Error generating backup codes:', error);
        throw new HTTPException(500, { message: 'Failed to generate backup codes' });
      }
    }
  )
  
  // Verify backup code
  .openapi(
    createRoute({
      method: 'post',
      path: '/backup-codes/verify',
      tags: ['MFA'],
      summary: 'Verify backup code',
      description: 'Verify a backup code during login process',
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            'application/json': {
              schema: verifyBackupCodeSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Backup code verification successful',
          content: {
            'application/json': {
              schema: TOTPVerifyResponseSchema,
            },
          },
        },
        400: {
          description: 'Bad request',
        },
        401: {
          description: 'Unauthorized',
        },
      },
    }),
    async (c) => {
      try {
        const user = c.get('user');
        const body = await c.req.json();
        
        // Validate request
        const validation = verifyBackupCodeSchema.safeParse(body);
        if (!validation.success) {
          return c.json({
            success: false,
            message: 'Invalid request',
          }, 400);
        }
        
        // Verify backup code
        const result = await mfaService.verifyBackupCode(
          user.id,
          validation.data.code
        );
        
        return c.json(result, result.success ? 200 : 400);
      } catch (error) {
        console.error('Error verifying backup code:', error);
        throw new HTTPException(500, { message: 'Failed to verify backup code' });
      }
    }
  ); 