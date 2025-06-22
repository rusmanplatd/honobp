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
