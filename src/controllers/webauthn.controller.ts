import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { WebAuthnService } from '../services/webauthn.service';
import { HTTPException } from 'hono/http-exception';

const webauthnService = new WebAuthnService();

// Schemas
const registerCredentialSchema = z.object({
  credentialName: z.string().min(1),
});

const verifyRegistrationSchema = z.object({
  registrationResponse: z.any(), // Complex object from @simplewebauthn/browser
  credentialName: z.string().min(1),
});

const authenticateSchema = z.object({
  authenticationResponse: z.any(), // Complex object from @simplewebauthn/browser
});

const credentialIdSchema = z.object({
  credentialId: z.number(),
});

const updateCredentialNameSchema = z.object({
  credentialId: z.number(),
  name: z.string().min(1),
});

// Response schemas
const registrationOptionsResponseSchema = z.object({
  success: z.boolean(),
  options: z.any(),
  message: z.string().optional(),
});

const verifyRegistrationResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  credential: z.any().optional(),
});

const authenticationOptionsResponseSchema = z.object({
  success: z.boolean(),
  options: z.any(),
  message: z.string().optional(),
});

const verifyAuthenticationResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  userId: z.number().optional(),
});

const credentialsResponseSchema = z.object({
  success: z.boolean(),
  credentials: z.array(z.object({
    id: z.number(),
    name: z.string(),
    createdAt: z.string(),
  })),
});

const successResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

// Routes
