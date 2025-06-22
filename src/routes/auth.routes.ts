import { OpenAPIHono } from '@hono/zod-openapi';
import { authRoutes } from '../controllers/auth.controller';
import { tenantMiddleware } from '../middlewares/tenant';
import { z } from 'zod';
import { createRoute } from '@hono/zod-openapi';

// Define common schemas for OpenAPI documentation
const userSchema = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string().email(),
});

const authResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    user: userSchema,
    token: z.string(),
  }),
});

const errorResponseSchema = z.object({
  success: z.boolean(),
  message: z.string(),
});

const app = new OpenAPIHono();

// Apply tenant middleware to all routes
app.use('/*', tenantMiddleware);

// Mount auth routes with OpenAPI documentation
app.route('/', authRoutes);

export default app; 