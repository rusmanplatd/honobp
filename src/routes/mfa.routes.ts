import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import {  } from '../controllers/mfa.controller';';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
import { z } from 'zod';

// Define common schemas for OpenAPI documentation
const mfaMethodSchema = z.enum(['totp', 'sms', 'email', 'backup', 'webauthn']);

const mfaStatusSchema = z.object({
  enabled: z.boolean(),
  preferredMethod: mfaMethodSchema.nullable(),
  methods: z.array(mfaMethodSchema),
});

const mfaStatusResponseSchema = z.object({
  success: z.boolean(),
  data: mfaStatusSchema,
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

const app = new OpenAPIHono();

// Apply tenant middleware
app.use('/*', tenantMiddleware);

// Apply authentication middleware to all routes
app.use('/*', authMiddleware);

// Mount MFA routes
app.route('/', new OpenAPIHono()
);

export default app; 