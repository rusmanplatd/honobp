import { z } from "zod";

// Schemas
export const initTOTPSchema = z.object({
  deviceName: z.string().optional(),
});

export const verifyTOTPSchema = z.object({
  deviceId: z.string(),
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
  phoneNumber: z
    .string()
    .regex(
      /^\+[1-9]\d{1,14}$/,
      "Phone number must be in international format (e.g., +12025550123)",
    ),
});

export const verifySMSSchema = z.object({
  deviceId: z.string(),
  code: z.string().length(6).regex(/^\d+$/),
});

export const sendSMSCodeSchema = z.object({
  deviceId: z.string(),
});

// Response schemas
export const TOTPInitResponseSchema = z.object({
  success: z.boolean(),
  data: z
    .object({
      deviceId: z.string(),
      qrCode: z.string(),
      secret: z.string(),
    })
    .optional(),
  message: z.string().optional(),
});

export const SMSInitResponseSchema = z.object({
  success: z.boolean(),
  deviceId: z.string().optional(),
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
