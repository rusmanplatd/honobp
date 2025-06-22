import { OpenAPIHono } from '@hono/zod-openapi';
import { tenantMiddleware } from '../middlewares/tenant';
import { z } from 'zod';
import {
  register,
  login,
  refreshToken,
  logout,
  verifyMFA,
  oauthLogin,
  oauthCallback
} from '../controllers/auth.controller';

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

// Define auth routes
const authRoutes = new OpenAPIHono()
  .post('/register', register)
  .post('/login', login)
  .post('/refresh-token', refreshToken)
  .post('/logout', logout)
  .post('/verify-mfa', verifyMFA)
  .post('/oauth/:provider', oauthLogin)
  .get('/oauth/:provider/callback', oauthCallback);

// Mount auth routes
app.route('/', authRoutes);

export default app; 