import { z } from "zod";

// Schemas
export const registerCredentialSchema = z.object({
  credentialName: z.string().min(1),
});

export const verifyRegistrationSchema = z.object({
  registrationResponse: z.any(), // Complex object from @simplewebauthn/browser
  credentialName: z.string().min(1),
});

export const authenticateSchema = z.object({
  authenticationResponse: z.any(), // Complex object from @simplewebauthn/browser
});

export const credentialIdSchema = z.object({
  credentialId: z.string(),
});

export const updateCredentialNameSchema = z.object({
  credentialId: z.string(),
  name: z.string().min(1),
});

// Response schemas
export const registrationOptionsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    options: z.any(),
  }),
  message: z.string().optional(),
  requestId: z.string().optional(),
});

export const verifyRegistrationResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    message: z.string(),
    credential: z.any().optional(),
  }),
  message: z.string().optional(),
  requestId: z.string().optional(),
});

export const authenticationOptionsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    options: z.any(),
  }),
  message: z.string().optional(),
  requestId: z.string().optional(),
});

export const verifyAuthenticationResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    message: z.string(),
    userId: z.string().optional(),
  }),
  message: z.string().optional(),
  requestId: z.string().optional(),
});

export const credentialsResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    credentials: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        createdAt: z.string(),
      }),
    ),
  }),
  message: z.string().optional(),
  requestId: z.string().optional(),
});

export const successResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    message: z.string(),
  }),
  message: z.string().optional(),
  requestId: z.string().optional(),
});
