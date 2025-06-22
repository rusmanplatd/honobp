import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { webauthnRoutes } from '../controllers/webauthn.controller';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';
import { z } from 'zod';

// Define common schemas for OpenAPI documentation
const credentialSchema = z.object({
  id: z.number(),
  name: z.string(),
  createdAt: z.string().datetime(),
});

const credentialsResponseSchema = z.object({
  success: z.boolean(),
  credentials: z.array(credentialSchema),
});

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

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

const app = new OpenAPIHono();

// Apply tenant middleware
app.use('/*', tenantMiddleware);

// Apply authentication middleware to most routes except public authentication
app.use('/authenticate/verify', tenantMiddleware);
app.use('/register/*', authMiddleware);
app.use('/credentials/*', authMiddleware);
app.use('/authenticate/options', authMiddleware);

// Mount WebAuthn routes
app.route('/', webauthnRoutes);

export default app; 