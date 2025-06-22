import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { 
  getMFAStatus,
  initializeTOTP,
  verifyTOTP,
  initializeSMS,
  verifySMS,
  sendSMSCode,
  generateBackupCodes,
  getBackupCodes,
  disableMFA,
  initTOTPSchema,
  verifyTOTPSchema,
  initSMSSchema,
  verifySMSSchema,
  sendSMSCodeSchema,
  TOTPInitResponseSchema,
  SMSInitResponseSchema,
  TOTPVerifyResponseSchema,
  MFAStatusResponseSchema,
  BackupCodesResponseSchema
} from '../controllers/mfa.controller';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
import { z } from 'zod';

const app = new OpenAPIHono();

// Apply tenant middleware
app.use('/*', tenantMiddleware);

// Apply authentication middleware to all routes
app.use('/*', authMiddleware);

// Define routes with OpenAPI documentation
const router = new OpenAPIHono()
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
    getMFAStatus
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
    initializeTOTP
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
    verifyTOTP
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
    initializeSMS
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
    verifySMS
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
    sendSMSCode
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
    generateBackupCodes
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
    getBackupCodes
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
    disableMFA
  );

// Mount MFA routes
app.route('/', router);

export default app; 