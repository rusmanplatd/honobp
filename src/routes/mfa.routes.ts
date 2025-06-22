import { OpenAPIHono } from '@hono/zod-openapi';
import { mfaRoutes } from '../controllers/mfa.controller';
import { authMiddleware } from '../middlewares/auth';
import { tenantMiddleware } from '../middlewares/tenant';

const app = new OpenAPIHono();

// Apply tenant middleware
app.use('/*', tenantMiddleware);

// Apply authentication middleware to all routes
app.use('/*', authMiddleware);

// Mount MFA routes
app.route('/', mfaRoutes);

export default app; 