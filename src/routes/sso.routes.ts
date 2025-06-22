import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import {  } from '../controllers/sso.controller';';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware } from '../middlewares/permission';
import { tenantMiddleware, requireTenantMiddleware } from '../middlewares/tenant';
import { z } from 'zod';

// Define common schemas for OpenAPI documentation
const providerSchema = z.object({
  id: z.number(),
  tenantId: z.number(),
  name: z.string(),
  type: z.string(),
  clientId: z.string(),
  clientSecret: z.string().optional(),
  authorizationUrl: z.string().optional(),
  tokenUrl: z.string().optional(),
  userInfoUrl: z.string().optional(),
  scope: z.string().optional(),
  enabled: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

const app = new OpenAPIHono();

// Apply tenant middleware to all routes
app.use('/*', tenantMiddleware);
app.use('/*', requireTenantMiddleware);

// Authentication endpoint doesn't need auth
app.use('/auth', async (c, next) => await next());

// Apply authentication middleware to all other routes
app.use('/*', authMiddleware);

// Apply permission middleware to management routes
app.use('/', permissionMiddleware('manage-sso'));

// Mount SSO routes
app.route('/', new OpenAPIHono()
);

export default app; 