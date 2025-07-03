import { z } from 'zod';

// Schema definitions
export const verifyEmailSchema = z.object({
  token: z.string(),
});

export const resendVerificationSchema = z.object({
  email: z.string().email().optional(),
});

export const responseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

export const verificationStatusSchema = z.object({
  verified: z.boolean(),
}); 